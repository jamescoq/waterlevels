import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mergeSameDay } from "./merge.ts";
import { readSnapshot, writeSnapshot } from "./output.ts";
import type { Snapshot, SnapshotStation } from "../shared/snapshot.ts";

const reading = (level: number): SnapshotStation => ({
  measuredAt: "2026-12-15T09:00:00+01:00",
  volumesMeasuredAt: null,
  level,
  volume: null,
  inflow: null,
  outflow: null,
  precipitation1h: null,
  precipitation24h: null,
  airTemperature: null,
  floodThresholds: null,
  purpose: null,
  storage: "undefined-zone",
  retentionControllable: "undefined-zone",
  retentionUncontrollable: "undefined-zone",
  note: "",
});

const snapshot = (over: Partial<Snapshot> = {}): Snapshot => ({
  schemaVersion: 1,
  date: "2026-12-15",
  fetchedAt: "2026-12-15T09:10:00.000Z",
  sources: { pmo: "ok", pod: "ok", poh: "ok", pvl: "ok", pla: "ok" },
  sourceReasons: { pmo: null, pod: null, poh: null, pvl: null, pla: null },
  stations: { "pmo-a": reading(1), "pod-a": reading(2), "poh-a": reading(3) },
  unmatched: [],
  warnings: [],
  ...over,
});

const local = snapshot({
  unmatched: [
    { source: "pmo", portalId: { id: "9", oid: "1" }, name: "Nová" },
    { source: "pod", portalId: { id: "8", oid: "1" }, name: "Jiná" },
  ],
  warnings: ["pmo: something", "pmo-a: level odd", "pod: something else"],
});
/** A later GitHub run: Moravy unreachable, Ohře paused. */
const github = snapshot({
  fetchedAt: "2026-12-15T22:00:00.000Z",
  sources: { pmo: "failed", pod: "ok", poh: "paused", pvl: "ok", pla: "ok" },
  sourceReasons: { pmo: "HTTP 503", pod: null, poh: "Cloudflare", pvl: null, pla: null },
  stations: { "pod-a": reading(20) },
});

describe("mergeSameDay (water-data-collection spec, Second run on the same day)", () => {
  it("keeps a source the later run could not collect and replaces the rest", () => {
    const { snapshot: merged, kept } = mergeSameDay(local, github);
    expect(kept).toEqual(["pmo", "poh"]);
    expect(merged.sources).toEqual(local.sources);
    expect(merged.sourceReasons).toEqual(local.sourceReasons);
    expect(merged.fetchedAt).toBe(github.fetchedAt);
    expect(merged.stations).toEqual({
      "pmo-a": reading(1),
      "pod-a": reading(20),
      "poh-a": reading(3),
    });
    expect(merged.unmatched.map((u) => u.name)).toEqual(["Nová"]);
    expect(merged.warnings).toEqual([
      "pmo: something",
      "pmo-a: level odd",
      expect.stringMatching(/^pmo: kept from an earlier run .* got "failed" \(HTTP 503\)$/),
      expect.stringMatching(/^poh: kept from an earlier run .* got "paused" \(Cloudflare\)$/),
    ]);
  });

  it("notes a kept source once, however many runs follow", () => {
    const twice = mergeSameDay(mergeSameDay(local, github).snapshot, github).snapshot;
    expect(twice.warnings.filter((w) => w.startsWith("pmo: kept"))).toHaveLength(1);
  });

  it("replaces the snapshot when every source was collected again", () => {
    const again = snapshot({ stations: { "pmo-a": reading(5) } });
    expect(mergeSameDay(local, again)).toEqual({ snapshot: again, kept: [] });
  });

  it("does not touch the first run of a day or another day's snapshot", () => {
    expect(mergeSameDay(null, github)).toEqual({ snapshot: github, kept: [] });
    const other = { ...local, date: "2026-12-14" };
    expect(mergeSameDay(other, github)).toEqual({ snapshot: github, kept: [] });
  });

  it("keeps the source in the stored file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "stavvody-merge-"));
    expect(await readSnapshot(dir, "2026-12-15")).toBeNull();
    await writeSnapshot(dir, local);
    expect((await writeSnapshot(dir, github)).kept).toEqual(["pmo", "poh"]);
    const stored = await readSnapshot(dir, "2026-12-15");
    expect(stored?.stations["pmo-a"]?.level).toBe(1);
    expect(stored?.stations["pod-a"]?.level).toBe(20);
  });
});
