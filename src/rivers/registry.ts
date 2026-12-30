/**
 * Builds the river-gauge registry (registry/rivers.json) from ČHMÚ's gauge lists, the usual
 * flows and the hand-kept list of paddling rivers (river-data-collection spec, "Gauge registry").
 */
import type { ChmiCurve, ChmiGauge, ChmiGaugeDetails } from "./chmi.ts";
import { DESKTOP_MAP_WIDTH, mapFrame } from "../shared/projection.ts";
import {
  NO_RIVER_NAME,
  gaugeSlug,
  type PaddlingList,
  type RiverArea,
  type RiverGauge,
  type RiverRegistry,
} from "../shared/rivers.ts";

const CHMI_PAGE_PREFIX = "https://hydro.chmi.cz/";
/** East of this the gauges numbered 2-04 are the Jeseníky streams, west the Lužická Nisa. */
const NISA_EAST_LON = 16;

/**
 * The area of the basin menu, from ČHMÚ's hydrological order number (design.md, Decision 3).
 * A navigation aid, not a statement of who manages the river.
 */
export function areaOf(hlgp4: string, river: string, lon: number): RiverArea {
  if (river === "Labe") return "labe";
  const match = /^(\d)-(\d\d)-/.exec(hlgp4);
  const main = match ? Number(match[1]) : null;
  const part = match ? Number(match[2]) : null;
  if (main === 1 && part !== null) {
    if (part >= 1 && part <= 5) return "labe";
    if (part >= 6 && part <= 12) return "vltavy";
    if (part >= 13 && part <= 15) return "ohre";
  }
  if (main === 2 && part !== null) {
    if (part >= 1 && part <= 3) return "odry";
    if (part === 4) return lon < NISA_EAST_LON ? "labe" : "odry";
  }
  if (main === 4 && part !== null) return part === 2 ? "vltavy" : "moravy";
  throw new Error(
    `No area is known for the hydrological order "${hlgp4}" (river ${river || "?"}). Add the rule to areaOf.`,
  );
}

type Unranked = Omit<RiverGauge, "rank">;

/** The gauges a paddling-list entry means: all of the river, or the ones it names. */
export function gaugesOf<G extends { river: string; name: string }>(
  entry: PaddlingList["rivers"][number],
  gauges: readonly G[],
): G[] {
  const onRiver = gauges.filter((g) => g.river === entry.river);
  return entry.gauges ? onRiver.filter((g) => entry.gauges!.includes(g.name)) : onRiver;
}

type Rankable = Pick<RiverGauge, "id" | "river" | "name" | "meanFlow">;

/** Larger mean flow first, gauges without one last, then by station number. */
const byFlow = (a: Rankable, b: Rankable) =>
  (b.meanFlow ?? -1) - (a.meanFlow ?? -1) || a.id.localeCompare(b.id);

/**
 * Order of importance on the map: one gauge of every paddling river, then the other gauges of
 * those rivers, then all the rest; within each step by mean flow. Only a gauge that passes
 * `canBeFirst` stands for its river in the first step.
 */
export function ranked<G extends Rankable>(
  gauges: readonly G[],
  paddling: PaddlingList,
  canBeFirst: (gauge: G) => boolean = () => true,
): G[] {
  const firsts: G[] = [];
  const others = new Set<G>();
  for (const entry of paddling.rivers) {
    const all = gaugesOf(entry, gauges);
    const matched = all.filter(canBeFirst);
    const label = `paddling river "${entry.river}"`;
    if (matched.length === 0) {
      throw new Error(
        `The ${label} matches no gauge. ČHMÚ's river names are case- and accent-sensitive.`,
      );
    }
    for (const name of entry.gauges ?? []) {
      if (!matched.some((g) => g.name === name)) {
        throw new Error(`The ${label} names the gauge "${name}", which ČHMÚ does not list on it.`);
      }
    }
    const sorted = [...matched].sort(byFlow);
    const first = entry.first ? sorted.find((g) => g.name === entry.first) : sorted[0];
    if (!first) {
      throw new Error(
        `The ${label} names "${entry.first}" as its first gauge, which is not among its gauges.`,
      );
    }
    firsts.push(first);
    for (const g of all) others.add(g);
  }
  for (const g of firsts) others.delete(g);
  const taken = new Set<G>([...firsts, ...others]);
  // A gauge listed under two entries keeps its first place.
  return [
    ...[...new Set(firsts)].sort(byFlow),
    ...[...others].sort(byFlow),
    ...gauges.filter((g) => !taken.has(g)).sort(byFlow),
  ];
}

export interface BuildRiverRegistryInput {
  gauges: ChmiGauge[];
  /** By objID. */
  details: Map<string, ChmiGaugeDetails>;
  /** By objID; a gauge without an entry, or with null, has no flow-duration curve. */
  curves: Map<string, ChmiCurve | null>;
  paddling: PaddlingList;
  builtAt: string;
}

export function buildRiverRegistry(input: BuildRiverRegistryInput): RiverRegistry {
  const frame = mapFrame(DESKTOP_MAP_WIDTH);
  const round = (n: number) => Math.round(n * 100) / 100;

  const unranked = input.gauges.map((gauge): Unranked => {
    const detail = input.details.get(gauge.objId);
    if (!detail) {
      throw new Error(
        `ČHMÚ's detail list (meta3.json) lacks the gauge ${gauge.name} (${gauge.objId}).`,
      );
    }
    const curve = input.curves.get(gauge.objId) ?? null;
    const river = gauge.river === "" ? NO_RIVER_NAME : gauge.river;
    const { x, y } = frame.project(gauge.lon, gauge.lat);
    const meanFlow = curve?.meanFlow ?? detail.qa;
    return {
      id: gauge.id,
      objId: gauge.objId,
      slug: gaugeSlug(river, gauge.name),
      river,
      name: gauge.name,
      area: areaOf(detail.hlgp4, river, gauge.lon),
      lat: gauge.lat,
      lon: gauge.lon,
      x: round(x),
      y: round(y),
      url: detail.url.startsWith(CHMI_PAGE_PREFIX) ? detail.url : null,
      meanFlow: meanFlow !== null && meanFlow > 0 ? meanFlow : null,
      curve: curve?.curve ?? null,
      flood: gauge.flood,
    };
  });

  const bySlug = new Map<string, Unranked>();
  for (const gauge of unranked) {
    const twin = bySlug.get(gauge.slug);
    if (twin) {
      throw new Error(
        `Two gauges would get the address "${gauge.slug}": ${twin.id} and ${gauge.id}.`,
      );
    }
    bySlug.set(gauge.slug, gauge);
  }

  return {
    schemaVersion: 1,
    builtAt: input.builtAt,
    gauges: ranked(unranked, input.paddling).map((gauge, rank) => ({ ...gauge, rank })),
  };
}
