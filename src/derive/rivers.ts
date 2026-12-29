/**
 * Builds public/data/rivers.json, the one file the river page reads: the gauge registry joined
 * with the day's readings, each gauge rated by the river-status rules. Whether a reading is too
 * old is left to the browser, which knows the time of the visit.
 */
import { floodStage, ratedState } from "../shared/river-status.ts";
import type { RiverReadings, RiverRegistry, Rivers } from "../shared/rivers.ts";

export interface BuildRiversInput {
  registry: RiverRegistry;
  /** rivers/latest.json of the data branch; null before the first collection. */
  readings: RiverReadings | null;
  now: Date;
}

export function buildRivers(input: BuildRiversInput): Rivers {
  const { registry, readings, now } = input;
  const gauges = [...registry.gauges]
    .sort((a, b) => a.rank - b.rank)
    .map((gauge) => {
      const reading = readings?.gauges[gauge.id] ?? null;
      return {
        id: gauge.id,
        slug: gauge.slug,
        river: gauge.river,
        name: gauge.name,
        area: gauge.area,
        x: gauge.x,
        y: gauge.y,
        url: gauge.url,
        meanFlow: gauge.meanFlow,
        curve: gauge.curve,
        flood: gauge.flood,
        reading,
        state: ratedState(reading?.flow ?? null, gauge.curve),
        floodStage: reading ? floodStage(reading, gauge.flood) : null,
      };
    });
  return {
    schemaVersion: 1,
    builtAt: now.toISOString(),
    collectedAt: readings?.collectedAt ?? null,
    gauges,
  };
}
