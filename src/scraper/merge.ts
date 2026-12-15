/**
 * Several runs on one day (water-data-collection spec, "Second run on the same day"): a run
 * replaces the day's snapshot, except that a source it could not collect keeps the values an
 * earlier run of the day did collect.
 */
import { SOURCE_CODES } from "../shared/registry.ts";
import type { Snapshot } from "../shared/snapshot.ts";

const KEPT = "kept from an earlier run of the day";

export interface MergeResult {
  snapshot: Snapshot;
  /** Sources whose values come from the earlier run. */
  kept: Snapshot["unmatched"][number]["source"][];
}

export function mergeSameDay(earlier: Snapshot | null, fresh: Snapshot): MergeResult {
  if (earlier === null || earlier.date !== fresh.date) return { snapshot: fresh, kept: [] };
  const kept = SOURCE_CODES.filter(
    (code) => fresh.sources[code] !== "ok" && earlier.sources[code] === "ok",
  );
  if (kept.length === 0) return { snapshot: fresh, kept };

  const snapshot: Snapshot = {
    ...fresh,
    sources: { ...fresh.sources },
    sourceReasons: { ...fresh.sourceReasons },
    stations: { ...fresh.stations },
    unmatched: [...fresh.unmatched, ...earlier.unmatched.filter((u) => kept.includes(u.source))],
    warnings: [...fresh.warnings],
  };
  for (const code of kept) {
    snapshot.sources[code] = "ok";
    snapshot.sourceReasons[code] = null;
    for (const [id, station] of Object.entries(earlier.stations)) {
      if (id.startsWith(`${code}-`)) snapshot.stations[id] = station;
    }
    // A source's warnings start with its code ("pmo: …") or a station id ("pmo-dalesice: …").
    snapshot.warnings.push(
      ...earlier.warnings.filter(
        (w) => (w.startsWith(`${code}:`) || w.startsWith(`${code}-`)) && !w.includes(KEPT),
      ),
      `${code}: ${KEPT}; the run at ${fresh.fetchedAt} got "${fresh.sources[code]}" (${fresh.sourceReasons[code]})`,
    );
  }
  return { snapshot, kept };
}
