import { beforeAll, describe, expect, it } from "vitest";
import { join } from "node:path";
import { buildHistories } from "./history.ts";
import { loadRegistry } from "../scraper/output.ts";
import type { StationsFile } from "../shared/registry.ts";
import type { Snapshot, SnapshotStation } from "../shared/snapshot.ts";

let registry: StationsFile;
beforeAll(async () => {
  ({ registry } = await loadRegistry(join(import.meta.dirname, "../../registry")));
});

const ORLIK = "pvl-orlik";

function reading(measuredAt: string | null, filledPct: number | null): SnapshotStation {
  return {
    measuredAt,
    volumesMeasuredAt: measuredAt,
    level: 340,
    volume: null,
    inflow: null,
    outflow: null,
    precipitation1h: null,
    precipitation24h: null,
    airTemperature: null,
    floodThresholds: null,
    purpose: null,
    storage: { filled: null, filledPct, free: null, freePct: null },
    retentionControllable: "undefined-zone",
    retentionUncontrollable: "undefined-zone",
    note: "",
  };
}

function snapshot(date: string, stations: Record<string, SnapshotStation>): Snapshot {
  const all = <T>(value: T) => ({ pmo: value, pod: value, poh: value, pvl: value, pla: value });
  return {
    schemaVersion: 1,
    date,
    fetchedAt: `${date}T09:00:00+01:00`,
    sources: all("ok" as const),
    sourceReasons: all(null),
    stations,
    unmatched: [],
    warnings: [],
  };
}

const historyOf = (id: string, snapshots: Snapshot[], from: StationsFile = registry) => {
  const { dates, fillPct } = buildHistories({ registry: from, snapshots }).find(
    (h) => h.id === id,
  )!;
  return dates.map((date, i) => [date, fillPct[i]]);
};

describe("buildHistories", () => {
  it("has one value per measured day, oldest first, and leaves missing days out", () => {
    expect(
      historyOf(ORLIK, [
        snapshot("2026-12-01", { [ORLIK]: reading("2026-12-01T07:00:00+01:00", 19.94) }),
        snapshot("2026-12-02", {}),
        snapshot("2026-12-03", { [ORLIK]: reading("2026-12-03T07:00:00+01:00", null) }),
        snapshot("2026-12-04", { [ORLIK]: reading("2026-12-04T07:00:00+01:00", 0) }),
      ]),
    ).toEqual([
      ["2026-12-01", 19.94],
      ["2026-12-04", 0],
    ]);
  });

  it("uses the Prague day of the measurement, not of the scrape", () => {
    expect(
      historyOf(ORLIK, [
        // Collected just after midnight, measured the evening before.
        snapshot("2026-12-02", { [ORLIK]: reading("2026-12-01T22:30:00Z", 20) }),
        snapshot("2026-12-03", { [ORLIK]: reading("2026-12-02T23:30:00Z", 21) }),
      ]),
    ).toEqual([
      ["2026-12-01", 20],
      ["2026-12-03", 21],
    ]);
  });

  it("falls back to the overview's time, then to the snapshot's date", () => {
    const noVolumesTime = {
      ...reading("2026-12-01T07:00:00+01:00", 20),
      volumesMeasuredAt: null,
    };
    expect(
      historyOf(ORLIK, [
        snapshot("2026-12-02", { [ORLIK]: noVolumesTime }),
        snapshot("2026-12-05", { [ORLIK]: reading(null, 21) }),
      ]),
    ).toEqual([
      ["2026-12-01", 20],
      ["2026-12-05", 21],
    ]);
  });

  it("adds no point when a portal repeats an old reading, and keeps the later value of a day", () => {
    expect(
      historyOf(ORLIK, [
        snapshot("2026-12-01", { [ORLIK]: reading("2026-12-01T07:00:00+01:00", 20) }),
        snapshot("2026-12-02", { [ORLIK]: reading("2026-12-01T07:00:00+01:00", 20) }),
        snapshot("2026-12-03", { [ORLIK]: reading("2026-12-01T18:00:00+01:00", 22) }),
      ]),
    ).toEqual([["2026-12-01", 22]]);
  });

  it("is empty without a storage zone and with a zone of zero height", () => {
    const noZone: SnapshotStation = {
      ...reading("2026-12-01T07:00:00+01:00", null),
      storage: "undefined-zone",
    };
    const day = snapshot("2026-12-01", {
      "pvl-bilsko": noZone,
      "pmo-nove-mlyny-stredni-nadrz": reading("2026-12-01T07:00:00+01:00", 100),
    });
    expect(historyOf("pvl-bilsko", [day])).toEqual([]);
    expect(historyOf("pmo-nove-mlyny-stredni-nadrz", [day])).toEqual([]);
  });

  it("has a file for every shown station, also before the first collection", () => {
    const hidden: StationsFile = {
      ...registry,
      stations: registry.stations.map((s) => (s.id === ORLIK ? { ...s, hidden: true } : s)),
    };
    const ids = buildHistories({ registry: hidden, snapshots: [] }).map((h) => h.id);
    expect(ids).toEqual(hidden.stations.filter((s) => !s.hidden).map((s) => s.id));
    expect(ids).not.toContain(ORLIK);
  });
});
