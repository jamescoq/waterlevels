/** Builds the fill history of every shown station from the snapshots (add-fill-history). */
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { HistorySchema, type History } from "../shared/history.ts";
import type { StationsFile } from "../shared/registry.ts";
import { pragueDate, type Snapshot } from "../shared/snapshot.ts";
import { hasZeroHeightZone } from "../shared/status.ts";

export interface BuildHistoriesOptions {
  registry: StationsFile;
  /** All snapshots, oldest first. */
  snapshots: Snapshot[];
}

/** One history per shown station; without points when its fill says nothing or is unknown. */
export function buildHistories({ registry, snapshots }: BuildHistoriesOptions): History[] {
  return registry.stations
    .filter((station) => !station.hidden)
    .map((station) => {
      const byDate = new Map<string, number>();
      // A zero-height zone's fill only flips between 0 and 100 %, so it is never shown.
      if (!hasZeroHeightZone(station.levels.storage, station.levels.permanent)) {
        for (const snapshot of snapshots) {
          const values = snapshot.stations[station.id];
          if (!values || values.storage === "undefined-zone") continue;
          if (values.storage.filledPct === null) continue;
          const measuredAt = values.volumesMeasuredAt ?? values.measuredAt;
          const date = measuredAt ? pragueDate(new Date(measuredAt)) : snapshot.date;
          byDate.set(date, values.storage.filledPct);
        }
      }
      const days = [...byDate].sort(([a], [b]) => a.localeCompare(b));
      return HistorySchema.parse({
        schemaVersion: 1,
        id: station.id,
        dates: days.map(([date]) => date),
        fillPct: days.map(([, fill]) => fill),
      });
    });
}

/** Writes the files into `dir`, replacing what an earlier build left there. */
export async function writeHistories(dir: string, histories: History[]): Promise<void> {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await Promise.all(histories.map((h) => writeFile(join(dir, `${h.id}.json`), JSON.stringify(h))));
}
