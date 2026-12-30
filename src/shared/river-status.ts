/**
 * Rules of the river-status spec that need no clock: the state from ČHMÚ's usual flows or from
 * estimated limits, the flood stage, and the gauge's place in the year. "Bez aktuálních dat" is added in the browser.
 */
import type { BuiltState, RatedState, RiverGauge, RiverReading } from "./rivers.ts";

/** Days of the flow-duration curve that bound "Běžný průtok". */
export const HIGH_FLOW_DAYS = 90;
export const LOW_FLOW_DAYS = 270;

const flowAt = (curve: NonNullable<RiverGauge["curve"]>, days: number) =>
  curve.find(([d]) => d === days)?.[1] ?? null;

/** Compares the flow with the whole year, never with the season. */
export function ratedState(flow: number | null, curve: RiverGauge["curve"]): BuiltState {
  if (flow === null || curve === null) return "no-comparison";
  const high = flowAt(curve, HIGH_FLOW_DAYS);
  const low = flowAt(curve, LOW_FLOW_DAYS);
  if (high === null || low === null) return "no-comparison";
  return stateWithin(flow, { low, high });
}

/** The limits of "Běžný průtok", m³/s. */
export interface UsualLimits {
  low: number;
  high: number;
}

export function stateWithin(flow: number, limits: UsualLimits): RatedState {
  if (flow < limits.low) return "low";
  return flow > limits.high ? "high" : "usual";
}

/**
 * The limits estimated from the mean flow Qa and the flow Q355 exceeded on 355 days a year,
 * where ČHMÚ gives no flow-duration curve. Fitted on ČHMÚ's gauges that have one; the state then
 * agrees on 93 % of the days of a year (add-povodi-gauges, Decision 2). Null without both numbers.
 */
export function estimatedLimits(meanFlow: number | null, q355: number | null): UsualLimits | null {
  if (meanFlow === null || q355 === null || q355 >= meanFlow) return null;
  const round = (flow: number) => Number(flow.toPrecision(4));
  return {
    low: round(0.201 * meanFlow + 1.02 * q355),
    high: round(1.085 * meanFlow + 0.172 * q355),
  };
}

/** The highest of ČHMÚ's flood stages that the reading reaches, by level or flow as ČHMÚ says. */
export function floodStage(reading: RiverReading, flood: RiverGauge["flood"]): 1 | 2 | 3 | null {
  if (flood === null) return null;
  const value = flood.by === "level" ? reading.level : reading.flow;
  if (value === null) return null;
  for (const stage of [3, 2, 1] as const) {
    const threshold = flood.stages[stage - 1];
    if (threshold !== null && threshold !== undefined && value >= threshold) return stage;
  }
  return null;
}

export type DaysAtLeast =
  { kind: "about"; days: number } | { kind: "under-30" } | { kind: "all-year" };

/**
 * On about how many days of an average year the gauge carries at least `flow`, interpolated
 * between the curve's points on a logarithmic scale of flow.
 */
export function daysAtLeast(flow: number, curve: [number, number][]): DaysAtLeast {
  const first = curve[0];
  const last = curve.at(-1);
  if (!first || !last) return { kind: "all-year" };
  if (flow >= first[1]) return { kind: "under-30" };
  if (flow <= last[1]) return { kind: "all-year" };
  const log = (value: number) => Math.log(Math.max(value, 1e-4));
  for (let i = 1; i < curve.length; i++) {
    const [daysA, flowA] = curve[i - 1]!;
    const [daysB, flowB] = curve[i]!;
    if (flow < flowB) continue;
    const share = (log(flowA) - log(flow)) / (log(flowA) - log(flowB) || 1);
    return { kind: "about", days: Math.round(daysA + (daysB - daysA) * share) };
  }
  return { kind: "all-year" };
}
