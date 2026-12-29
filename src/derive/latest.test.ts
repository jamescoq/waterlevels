import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import { buildLatest } from "./latest.ts";
import { collect, type PageFetcher } from "../scraper/collect.ts";
import { loadRegistry } from "../scraper/output.ts";
import { SOURCES } from "../scraper/sources.ts";
import type { OverridesFile, StationsFile } from "../shared/registry.ts";
import type { Snapshot, SourceStatus } from "../shared/snapshot.ts";

const root = join(import.meta.dirname, "../..");
const now = new Date("2026-11-22T11:00:00+01:00");

const fixtures: PageFetcher = {
  async get(url) {
    const source = SOURCES.find((s) => url.startsWith(new URL("/", s.baseUrl).href))!;
    const page = url.endsWith("Prehled.aspx")
      ? "overview"
      : url.endsWith("Objemy.aspx")
        ? "volumes"
        : null;
    const body = page
      ? await readFile(join(root, "test/fixtures", source.code, `${page}.html`), "utf8")
      : "";
    return {
      url,
      finalUrl: url,
      status: page ? 200 : 404,
      body,
      error: null,
      attempts: 1,
      durationMs: 0,
    };
  },
};

let registry: StationsFile;
let overrides: OverridesFile;
let today: Snapshot;

/** The same day shifted 24 h back, with one level changed. */
function dayBefore(snapshot: Snapshot, levelDelta: Record<string, number> = {}): Snapshot {
  const shift = (iso: string | null) =>
    iso === null
      ? null
      : new Date(Date.parse(iso) - 24 * 3600_000).toISOString().replace(".000Z", "+00:00");
  return {
    ...snapshot,
    date: "2026-11-21",
    fetchedAt: new Date(Date.parse(snapshot.fetchedAt) - 24 * 3600_000).toISOString(),
    stations: Object.fromEntries(
      Object.entries(snapshot.stations).map(([id, s]) => [
        id,
        {
          ...s,
          measuredAt: shift(s.measuredAt),
          level: s.level === null ? null : s.level - (levelDelta[id] ?? 0),
        },
      ]),
    ),
  };
}

beforeAll(async () => {
  ({ registry, overrides } = await loadRegistry(join(root, "registry")));
  const result = await collect({
    fetcher: fixtures,
    registry,
    overrides,
    now,
    sleep: async () => {},
  });
  if (!result.ok) throw new Error(result.reason);
  today = result.snapshot;
});

const station = (latest: ReturnType<typeof buildLatest>, id: string) => {
  const s = latest.stations.find((x) => x.id === id);
  if (!s) throw new Error(`no ${id}`);
  return s;
};

describe("buildLatest", () => {
  it("derives statuses from the day's values", () => {
    const latest = buildLatest({ registry, overrides, snapshots: [today], now });
    expect(station(latest, "pod-kruzberk")).toMatchObject({ buildStatus: "high", fillPct: 92.06 });
    expect(station(latest, "pvl-lipno-1")).toMatchObject({ buildStatus: "medium", fillPct: 46.53 });
    expect(station(latest, "pvl-bilsko")).toMatchObject({
      buildStatus: "level-only",
      levelOnlyReason: "fill-not-published",
    });
    expect(station(latest, "pod-slezska-harta")).toMatchObject({
      sourceName: "Povodí Odry",
      storageFilled: 147.92,
      storageCapacity: 186.23,
      level: 491.13,
      outflow: 4.54,
      isLastKnown: false,
    });
  });

  it("shows a paused source's stations as Bez dat without values (spec: Source paused)", () => {
    const latest = buildLatest({ registry, overrides, snapshots: [today], now });
    expect(station(latest, "poh-flaje")).toMatchObject({
      buildStatus: "no-data",
      sourceStatus: "paused",
      isLastKnown: false,
      level: null,
    });
  });

  /** `snapshot` as a run that did not collect one source would have stored it. */
  const without = (snapshot: Snapshot, code: "pla" | "poh", status: SourceStatus): Snapshot => ({
    ...snapshot,
    sources: { ...snapshot.sources, [code]: status },
    stations: Object.fromEntries(
      Object.entries(snapshot.stations).filter(([id]) => !id.startsWith(`${code}-`)),
    ),
  });

  it("shows yesterday's values when a source fails today (spec: Source failed once)", () => {
    const yesterday = dayBefore(today);
    const build = (at: Date) =>
      station(
        buildLatest({
          registry,
          overrides,
          snapshots: [dayBefore(yesterday), yesterday, without(today, "pla", "failed")],
          now: at,
        }),
        "pla-bedrichov",
      );
    expect(build(now)).toMatchObject({
      buildStatus: "above-storage",
      sourceStatus: "ok",
      isLastKnown: false,
      level: 773.64,
      measuredAt: "2026-11-21T09:20:00+00:00",
      // Against the day before the shown measurement, not against itself.
      changeCm: 0,
    });
    // 36 h after yesterday's run the values are only the last known ones.
    expect(build(new Date("2026-11-22T23:30:00+01:00"))).toMatchObject({
      buildStatus: "no-data",
      sourceStatus: "failed",
      isLastKnown: true,
      level: 773.64,
    });
  });

  it("shows a paused source collected on the owner's computer (spec: Source collected locally)", () => {
    const id = "poh-flaje";
    const local: Snapshot = {
      ...dayBefore(today),
      sources: { ...today.sources, poh: "ok" },
      stations: { [id]: dayBefore(today).stations["pod-slezska-harta"]! },
    };
    const latest = buildLatest({ registry, overrides, snapshots: [local, today], now });
    expect(station(latest, id)).toMatchObject({ sourceStatus: "ok", level: 491.13 });
    expect(station(latest, id).buildStatus).not.toBe("no-data");
  });

  it("computes the change since yesterday", () => {
    const latest = buildLatest({
      registry,
      overrides,
      snapshots: [dayBefore(today, { "pod-slezska-harta": 0.05 }), today],
      now,
    });
    expect(station(latest, "pod-slezska-harta").changeCm).toBe(5);
    expect(station(latest, "pod-kruzberk").changeCm).toBe(0);
    expect(
      buildLatest({ registry, overrides, snapshots: [today], now }).stations[0]!.changeCm,
    ).toBeNull();
  });

  it("applies an active planned drawdown with its reason", () => {
    const latest = buildLatest({
      registry,
      overrides: {
        "pvl-lipno-1": { status: "planned", reason: "Oprava hráze", until: "2026-12-31" },
      },
      snapshots: [today],
      now,
    });
    expect(station(latest, "pvl-lipno-1")).toMatchObject({
      buildStatus: "planned",
      overrideReason: "Oprava hráze",
    });
  });

  it("shows a zero-height storage zone as Jen hladina without the portal's 0 or 100 %", () => {
    const id = "pmo-nove-mlyny-stredni-nadrz";
    const day = today.stations[id]!;
    expect(registry.stations.find((s) => s.id === id)!.levels).toMatchObject({
      storage: 170,
      permanent: 170,
    });
    // Povodí Moravy's figures for 4 Dec 2026 (170.00 m, 0 %) and 29 Nov 2026 (170.14 m, 100 %).
    const empty = { filled: 0, filledPct: 0, free: 17.55, freePct: 100 };
    const full = { filled: 17.55, filledPct: 100, free: 0, freePct: 0 };
    const readings = [
      { level: 170, storage: empty, retention: 0 },
      { level: 170.14, storage: full, retention: 1.43 },
    ];
    for (const { level, storage, retention } of readings) {
      const snapshot: Snapshot = {
        ...today,
        stations: {
          ...today.stations,
          [id]: {
            ...day,
            level,
            storage,
            retentionControllable: {
              filled: retention,
              filledPct: null,
              free: null,
              freePct: null,
            },
          },
        },
      };
      const latest = buildLatest({ registry, overrides, snapshots: [snapshot], now });
      expect(station(latest, id)).toMatchObject({
        buildStatus: "level-only",
        levelOnlyReason: "zero-height-zone",
        fillPct: null,
        fillPctRaw: null,
        storageFilled: null,
        storageCapacity: null,
        level,
      });
    }
  });

  it("leaves out hidden stations", () => {
    const hidden = {
      ...registry,
      stations: registry.stations.map((s) => (s.id === "pvl-jince" ? { ...s, hidden: true } : s)),
    };
    const latest = buildLatest({ registry: hidden, overrides, snapshots: [today], now });
    expect(latest.stations.some((s) => s.id === "pvl-jince")).toBe(false);
  });

  it("works before the first collection, with every station Bez dat", () => {
    const latest = buildLatest({ registry, overrides, snapshots: [], now });
    expect(latest.lastSuccessfulFetch).toBeNull();
    expect(new Set(latest.stations.map((s) => s.buildStatus))).toEqual(new Set(["no-data"]));
  });

  it("orders larger circles first and places every station with coordinates", () => {
    const latest = buildLatest({ registry, overrides, snapshots: [today], now });
    const radii = latest.stations.map((s) => s.desktop?.r ?? 0);
    expect(radii).toEqual([...radii].sort((a, b) => b - a));
    const withCoordinates = registry.stations.filter((s) => s.lat !== null).length;
    expect(latest.stations.filter((s) => s.desktop !== null)).toHaveLength(withCoordinates);
    expect(latest.map.desktop.width).toBe(880);
  });

  it("gives each placed station its true place, within 16 px of its circle", () => {
    const latest = buildLatest({ registry, overrides, snapshots: [today], now });
    for (const s of latest.stations) {
      expect(s.place === null, s.id).toBe(s.desktop === null);
      if (!s.place || !s.desktop || !s.phone) continue;
      expect(Math.hypot(s.desktop.x - s.place.x, s.desktop.y - s.place.y)).toBeLessThan(16.2);
      const phone = 358 / 880;
      expect(Math.hypot(s.phone.x - s.place.x * phone, s.phone.y - s.place.y * phone)).toBeLessThan(
        16.2,
      );
    }
  });

  it("stays under 50 KB gzipped", () => {
    const latest = buildLatest({ registry, overrides, snapshots: [dayBefore(today), today], now });
    expect(gzipSync(JSON.stringify(latest)).length).toBeLessThan(50 * 1024);
  });
});
