import { describe, expect, it } from "vitest";
import { buildRivers } from "./rivers.ts";
import {
  RiversSchema,
  type RiverGauge,
  type RiverReading,
  type RiverReadings,
  type RiverRegistry,
} from "../shared/rivers.ts";

const now = new Date("2026-12-29T09:00:00Z");
/** Labe – Špindlerův Mlýn: Q270 0,848, Q90 2,63. */
const curve: [number, number][] = [
  [30, 5.43],
  [60, 3.56],
  [90, 2.63],
  [120, 2.05],
  [150, 1.66],
  [180, 1.38],
  [210, 1.16],
  [240, 0.99],
  [270, 0.848],
  [300, 0.71],
  [330, 0.566],
  [355, 0.386],
  [364, 0.259],
];
const gauge = (rank: number, over: Partial<RiverGauge> = {}): RiverGauge => ({
  id: `00${rank}000`,
  objId: `0-203-1-00${rank}000`,
  slug: `labe-stanice-${rank}`,
  river: "Labe",
  name: `Stanice ${rank}`,
  area: "labe",
  lat: 50.72,
  lon: 15.6,
  x: 400 + rank,
  y: 100,
  url: "https://hydro.chmi.cz/hpps/pov/objekt/307053",
  meanFlow: 2.3,
  curve,
  flood: { by: "level", stages: [165, 200, 220] },
  rank,
  ...over,
});
const reading = (over: Partial<RiverReading> = {}): RiverReading => ({
  measuredAt: "2026-12-29T08:10:00.000Z",
  flow: 1.2,
  level: 90,
  flowChange3h: -0.02,
  levelChange3h: -1,
  affected: false,
  ...over,
});
const registry: RiverRegistry = {
  schemaVersion: 1,
  builtAt: "2026-12-29T00:00:00.000Z",
  gauges: [
    gauge(0),
    gauge(1),
    gauge(2),
    gauge(3, { curve: null, flood: { by: "flow", stages: [11.5, 17.6, 25.3] } }),
    gauge(4, { flood: null }),
    gauge(5),
  ],
};
const readings: RiverReadings = {
  schemaVersion: 1,
  collectedAt: "2026-12-29T08:30:00.000Z",
  gauges: {
    "000000": reading({ flow: 0.84 }),
    "001000": reading({ flow: 1.2, level: 204 }),
    "002000": reading({ flow: 2.66, level: 230 }),
    "003000": reading({ flow: 18, level: 500 }),
    "004000": reading({ flow: null, level: 300 }),
  },
  kept: [],
  unregistered: [],
};

describe("buildRivers", () => {
  const rivers = buildRivers({ registry, readings, now });
  const of = (rank: number) => rivers.gauges[rank]!;

  it("rates each gauge against its own flow-duration curve", () => {
    expect(rivers.gauges.map((g) => g.state)).toEqual([
      "low",
      "usual",
      "high",
      "no-comparison",
      "no-comparison",
      "no-comparison",
    ]);
  });

  it("gives the flood stage by level or by flow, as the gauge's thresholds say", () => {
    expect(rivers.gauges.map((g) => g.floodStage)).toEqual([null, 2, 3, 2, null, null]);
  });

  it("keeps the reading and leaves a gauge without one empty", () => {
    expect(of(1).reading).toEqual(reading({ flow: 1.2, level: 204 }));
    expect(of(5)).toMatchObject({ reading: null, state: "no-comparison", floodStage: null });
  });

  it("writes the gauges in rank order, also from a shuffled registry", () => {
    const shuffled = { ...registry, gauges: [...registry.gauges].reverse() };
    expect(buildRivers({ registry: shuffled, readings, now }).gauges.map((g) => g.slug)).toEqual(
      registry.gauges.map((g) => g.slug),
    );
  });

  it("passes its schema and drops what the page does not use", () => {
    expect(() => RiversSchema.parse(rivers)).not.toThrow();
    expect(Object.keys(of(0))).not.toContain("objId");
    expect(Object.keys(of(0))).not.toContain("lat");
    expect(Object.keys(of(0))).not.toContain("rank");
    expect(rivers).toMatchObject({
      schemaVersion: 1,
      builtAt: "2026-12-29T09:00:00.000Z",
      collectedAt: "2026-12-29T08:30:00.000Z",
    });
  });

  it("builds a page without readings before the first collection", () => {
    const empty = buildRivers({ registry, readings: null, now });
    expect(empty.collectedAt).toBeNull();
    expect(empty.gauges).toHaveLength(6);
    expect(empty.gauges.every((g) => g.reading === null && g.state === "no-comparison")).toBe(true);
    expect(() => RiversSchema.parse(empty)).not.toThrow();
  });

  it("ignores a reading of a gauge the registry does not have", () => {
    const extra = { ...readings, gauges: { ...readings.gauges, "999000": reading() } };
    expect(buildRivers({ registry, readings: extra, now }).gauges).toHaveLength(6);
  });
});
