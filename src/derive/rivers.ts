/**
 * Builds public/data/rivers.json, the one file the river page reads: ČHMÚ's gauges joined with
 * the day's readings, the flows ČHMÚ lacks and the gauges it does not have from the Povodí, each
 * gauge rated by the river-status rules. Whether a reading is too old is left to the browser,
 * which knows the time of the visit.
 */
import { gaugePage } from "../rivers/povodi.ts";
import { ranked } from "../rivers/registry.ts";
import { SOURCES } from "../scraper/sources.ts";
import {
  povodiKey,
  type PovodiGauge,
  type PovodiPair,
  type PovodiReadings,
  type PovodiRegistry,
} from "../shared/povodi.ts";
import { DESKTOP_MAP_WIDTH, mapFrame } from "../shared/projection.ts";
import { estimatedLimits, floodStage, ratedState, stateWithin } from "../shared/river-status.ts";
import type {
  PaddlingList,
  RiverGauge,
  RiverReading,
  RiverReadings,
  RiverRegistry,
  Rivers,
} from "../shared/rivers.ts";

export interface BuildRiversInput {
  registry: RiverRegistry;
  /** rivers/latest.json of the data branch; null before the first collection. */
  readings: RiverReadings | null;
  /** Without it the page has ČHMÚ's gauges only. */
  povodi?: {
    registry: PovodiRegistry;
    /** rivers/povodi.json of the data branch; null before the first collection. */
    readings: PovodiReadings | null;
    paddling: PaddlingList;
  };
  now: Date;
}

type BuiltGauge = Rivers["gauges"][number];

/** A level from ČHMÚ and a flow from the Povodí are shown together only this close in time. */
const MAX_TIME_APART_MS = 6 * 3600_000;

export function buildRivers(input: BuildRiversInput): Rivers {
  const { registry, readings, povodi, now } = input;
  const pairs = new Map(povodi?.registry.pairs.map((pair) => [pair.gauge, pair]));
  const gauges = [...registry.gauges]
    .sort((a, b) => a.rank - b.rank)
    .map((gauge) =>
      chmiGauge(
        gauge,
        readings?.gauges[gauge.id] ?? null,
        pairs.get(gauge.slug),
        povodi?.readings ?? null,
      ),
    );
  const added = (povodi?.registry.gauges ?? []).flatMap(
    (gauge) => povodiGauge(gauge, povodi!.readings) ?? [],
  );
  return {
    schemaVersion: 1,
    builtAt: now.toISOString(),
    collectedAt: readings?.collectedAt ?? null,
    gauges:
      added.length === 0
        ? gauges
        : ranked([...gauges, ...added], povodi!.paddling, (gauge) => gauge.source === "chmi"),
  };
}

const fromPovodi = (reading: PovodiReadings["gauges"][string]): RiverReading => ({
  ...reading,
  flowChange3h: null,
  levelChange3h: null,
  affected: false,
});

function chmiGauge(
  gauge: RiverGauge,
  own: RiverReading | null,
  pair: PovodiPair | undefined,
  povodi: PovodiReadings | null,
): BuiltGauge {
  const url = pair ? gaugePage(pair) : null;
  // A Povodí that is taken out gives neither flows nor estimates.
  const usedPair = pair && url !== null ? pair : undefined;

  let reading = own;
  let flowFrom: BuiltGauge["flowFrom"];
  const theirs = usedPair ? povodi?.gauges[povodiKey(usedPair)] : undefined;
  if (usedPair && theirs && theirs.flow !== null && (own === null || own.flow === null)) {
    const later = own ? Date.parse(theirs.measuredAt) - Date.parse(own.measuredAt) : Infinity;
    const joined = own !== null && Math.abs(later) <= MAX_TIME_APART_MS;
    if (joined) {
      reading = { ...own, flow: theirs.flow, flowChange3h: null };
    } else if (later > 0) {
      reading = fromPovodi(theirs);
    }
    if (reading !== own) {
      flowFrom = {
        source: usedPair.source,
        url,
        measuredAt: theirs.measuredAt,
        level: !joined,
      };
    }
  }

  return {
    id: gauge.id,
    slug: gauge.slug,
    river: gauge.river,
    name: gauge.name,
    area: gauge.area,
    x: gauge.x,
    y: gauge.y,
    source: "chmi",
    url: gauge.url,
    meanFlow: gauge.meanFlow,
    curve: gauge.curve,
    flood: gauge.flood,
    reading,
    ...(flowFrom ? { flowFrom } : {}),
    ...rated(reading, gauge.curve, usedPair),
    // ČHMÚ's limits belong to its own measurement.
    floodStage: own ? floodStage(own, gauge.flood) : null,
  };
}

/** A gauge ČHMÚ does not have; null when its Povodí is taken out. */
function povodiGauge(gauge: PovodiGauge, povodi: PovodiReadings | null): BuiltGauge | null {
  const url = gaugePage(gauge);
  if (url === null) return null;
  const stored = povodi?.gauges[povodiKey(gauge)];
  const reading = stored ? fromPovodi(stored) : null;
  const { x, y } = mapFrame(DESKTOP_MAP_WIDTH).project(gauge.lon, gauge.lat);
  const round = (n: number) => Math.round(n * 100) / 100;
  const flood = gauge.flood && { by: "level" as const, stages: gauge.flood };
  return {
    id: povodiKey(gauge),
    slug: gauge.slug,
    river: gauge.river,
    name: gauge.name,
    area: SOURCES.find((source) => source.code === gauge.source)!.basin,
    x: round(x),
    y: round(y),
    source: gauge.source,
    url,
    meanFlow: gauge.meanFlow,
    curve: null,
    flood,
    reading,
    ...rated(reading, null, gauge),
    floodStage: reading ? floodStage(reading, flood) : null,
  };
}

/** The state by ČHMÚ's usual flows; without them by limits estimated from the Povodí's numbers. */
function rated(
  reading: RiverReading | null,
  curve: RiverGauge["curve"],
  usual: Pick<PovodiPair, "source" | "meanFlow" | "q355"> | undefined,
): Pick<BuiltGauge, "state" | "estimate"> {
  const flow = reading?.flow ?? null;
  const limits = curve === null && usual ? estimatedLimits(usual.meanFlow, usual.q355) : null;
  if (!limits || !usual) return { state: ratedState(flow, curve) };
  return {
    state: flow === null ? "no-comparison" : stateWithin(flow, limits),
    estimate: { ...limits, source: usual.source },
  };
}
