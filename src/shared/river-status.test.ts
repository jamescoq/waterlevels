import { describe, expect, it } from "vitest";
import { daysAtLeast, estimatedLimits, floodStage, ratedState } from "./river-status.ts";
import { gaugeSlug, type RiverGauge, type RiverReading } from "./rivers.ts";

/** ČHMÚ's flow-duration curve of Labe – Špindlerův Mlýn (1991–2020). */
const curve: [number, number][] = [
  [30, 5.43],
  [60, 3.6],
  [90, 2.63],
  [120, 1.99],
  [150, 1.57],
  [180, 1.3],
  [210, 1.11],
  [240, 0.964],
  [270, 0.848],
  [300, 0.711],
  [330, 0.55],
  [355, 0.419],
  [364, 0.259],
];

const reading = (over: Partial<RiverReading>): RiverReading => ({
  measuredAt: "2026-12-29T09:30:00Z",
  flow: 2.66,
  level: 103,
  flowChange3h: null,
  levelChange3h: null,
  affected: false,
  ...over,
});

// One row per scenario of the river-status spec, "State from the usual flows".
describe("ratedState", () => {
  it.each<[number | null, RiverGauge["curve"], string]>([
    [0.84, curve, "low"],
    [0.848, curve, "usual"],
    [2.63, curve, "usual"],
    [2.66, curve, "high"],
    [null, curve, "no-comparison"],
    [2.66, null, "no-comparison"],
    [2.66, curve.filter(([days]) => days !== 90), "no-comparison"],
    [2.66, curve.filter(([days]) => days !== 270), "no-comparison"],
  ])("flow %s → %s", (flow, c, expected) => {
    expect(ratedState(flow, c)).toBe(expected);
  });
});

describe("floodStage", () => {
  const byLevel: RiverGauge["flood"] = { by: "level", stages: [165, 200, 220] };

  it("gives the highest stage whose level threshold is reached", () => {
    expect(floodStage(reading({ level: 204 }), byLevel)).toBe(2);
    expect(floodStage(reading({ level: 220 }), byLevel)).toBe(3);
    expect(floodStage(reading({ level: 165 }), byLevel)).toBe(1);
    expect(floodStage(reading({ level: 164 }), byLevel)).toBeNull();
  });

  it("compares the flow when ČHMÚ says so", () => {
    const byFlow: RiverGauge["flood"] = { by: "flow", stages: [11.5, 17.6, 25.3] };
    expect(floodStage(reading({ flow: 18, level: 999 }), byFlow)).toBe(2);
    expect(floodStage(reading({ flow: null, level: 999 }), byFlow)).toBeNull();
  });

  it("skips thresholds ČHMÚ does not publish", () => {
    expect(floodStage(reading({ level: 170 }), { by: "level", stages: [null, null, 166] })).toBe(3);
    expect(floodStage(reading({ level: 170 }), { by: "level", stages: [150, null, 180] })).toBe(1);
  });

  it("gives no stage without thresholds or without the compared value", () => {
    expect(floodStage(reading({ level: 500 }), null)).toBeNull();
    expect(floodStage(reading({ level: null }), byLevel)).toBeNull();
  });
});

describe("daysAtLeast", () => {
  it("interpolates between two points of the curve", () => {
    expect(daysAtLeast(0.906, curve)).toEqual({ kind: "about", days: 255 });
  });

  it("gives a point's own days at that point's flow", () => {
    expect(daysAtLeast(2.63, curve)).toEqual({ kind: "about", days: 90 });
  });

  it("says under 30 days at or above the 30-day flow", () => {
    expect(daysAtLeast(5.43, curve)).toEqual({ kind: "under-30" });
    expect(daysAtLeast(40, curve)).toEqual({ kind: "under-30" });
  });

  it("says all year at or below the 364-day flow", () => {
    expect(daysAtLeast(0.259, curve)).toEqual({ kind: "all-year" });
    expect(daysAtLeast(0, curve)).toEqual({ kind: "all-year" });
  });
});

describe("gaugeSlug", () => {
  it.each([
    ["Sázava", "Kácov", "sazava-kacov"],
    ["", "Šumperk náhon", "sumperk-nahon"],
    ["Tok neuveden", "Šumperk náhon", "sumperk-nahon"],
    ["Labe", "Hřensko - Labe", "labe-hrensko-labe"],
    ["Polečnice (Kájovský potok)", "Novosedly", "polecnice-kajovsky-potok-novosedly"],
  ])("%s + %s → %s", (river, name, slug) => {
    expect(gaugeSlug(river, name)).toBe(slug);
  });
});

describe("estimatedLimits (river-status spec, Estimated comparison)", () => {
  it("gives the limits of the usual flow from the mean flow and Q355", () => {
    const { low, high } = estimatedLimits(10, 1)!;
    expect(low).toBe(3.03);
    expect(high).toBe(11.02);
  });

  it("gives them on four figures: an estimate, and it travels to every visitor", () => {
    expect(estimatedLimits(0.178, 0.034)).toEqual({ low: 0.07046, high: 0.199 });
  });

  it("needs both numbers, the drought limit under the mean flow", () => {
    expect(estimatedLimits(10, null)).toBeNull();
    expect(estimatedLimits(null, 1)).toBeNull();
    expect(estimatedLimits(1, 1)).toBeNull();
  });
});
