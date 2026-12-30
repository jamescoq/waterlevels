import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildRivers } from "./rivers.ts";
import {
  PovodiRegistrySchema,
  type PovodiGauge,
  type PovodiPair,
  type PovodiReading,
} from "../shared/povodi.ts";
import { estimatedLimits } from "../shared/river-status.ts";
import {
  PaddlingListSchema,
  RiverRegistrySchema,
  RiversSchema,
  type RiverGauge,
  type RiverReading,
} from "../shared/rivers.ts";

const now = new Date("2026-12-30T11:00:00Z");
const curve: [number, number][] = [
  [30, 80],
  [90, 50],
  [270, 20],
  [364, 10],
];
const chmi = (slug: string, over: Partial<RiverGauge> = {}): RiverGauge => ({
  id: slug,
  objId: `0-203-1-${slug}`,
  slug,
  river: "Labe",
  name: slug,
  area: "labe",
  lat: 50,
  lon: 15,
  x: 400,
  y: 200,
  url: `https://hydro.chmi.cz/${slug}`,
  meanFlow: 40,
  curve,
  flood: { by: "level", stages: [200, 300, 400] },
  rank: 0,
  ...over,
});
const chmiReading = (over: Partial<RiverReading> = {}): RiverReading => ({
  measuredAt: "2026-12-30T09:30:00.000Z",
  flow: 30,
  level: 90,
  flowChange3h: 1,
  levelChange3h: 2,
  affected: false,
  ...over,
});
const pair = (gauge: string, over: Partial<PovodiPair> = {}): PovodiPair => ({
  source: "pla",
  id: "61",
  oid: "1",
  gauge,
  meanFlow: 10,
  q355: 1,
  ...over,
});
const topelec: PovodiGauge = {
  source: "pvl",
  id: "OTTO",
  oid: "2",
  slug: "otava-topelec",
  river: "Otava",
  name: "Topělec",
  lat: 49.345,
  lon: 14.149,
  place: "river",
  meanFlow: 23.5,
  q355: 5.49,
  flood: [250, 300, null],
};

interface Case {
  gauges?: RiverGauge[];
  readings?: Record<string, RiverReading>;
  pairs?: PovodiPair[];
  added?: PovodiGauge[];
  povodi?: Record<string, PovodiReading> | null;
  paddling?: string[];
}
const build = (c: Case) =>
  buildRivers({
    registry: {
      schemaVersion: 1,
      builtAt: "2026-12-29T00:00:00.000Z",
      gauges: (c.gauges ?? []).map((g, rank) => ({ ...g, rank })),
    },
    readings: {
      schemaVersion: 1,
      collectedAt: "2026-12-30T10:00:00.000Z",
      gauges: c.readings ?? {},
      kept: [],
      unregistered: [],
    },
    povodi: {
      registry: {
        schemaVersion: 1,
        builtAt: "2026-12-30T00:00:00.000Z",
        pairs: c.pairs ?? [],
        gauges: c.added ?? [],
        ignored: [],
      },
      readings:
        c.povodi === null ? null : { schemaVersion: 1, sources: {}, gauges: c.povodi ?? {} },
      paddling: { schemaVersion: 1, rivers: (c.paddling ?? []).map((river) => ({ river })) },
    },
    now,
  });
const PLA = "https://www.pla.cz/portal/sap/cz/pc/Mereni.aspx?id=61&oid=1";
const fresh = { measuredAt: "2026-12-30T10:00:00.000Z", flow: 85.17, level: 91 };

describe("buildRivers, flow from the Povodí (river-status spec)", () => {
  it("fills a missing flow, keeps ČHMÚ's level and compares with ČHMÚ's usual flows", () => {
    const [gauge] = build({
      gauges: [chmi("labe-nymburk")],
      readings: { "labe-nymburk": chmiReading({ flow: null, flowChange3h: null }) },
      pairs: [pair("labe-nymburk")],
      povodi: { "pla-61": fresh },
    }).gauges;
    expect(gauge).toMatchObject({
      source: "chmi",
      url: "https://hydro.chmi.cz/labe-nymburk",
      state: "high",
      reading: {
        measuredAt: "2026-12-30T09:30:00.000Z",
        flow: 85.17,
        level: 90,
        flowChange3h: null,
        levelChange3h: 2,
      },
      flowFrom: { source: "pla", url: PLA, measuredAt: "2026-12-30T10:00:00.000Z", level: false },
    });
    expect(gauge).not.toHaveProperty("estimate");
  });

  it("shows ČHMÚ's flow when both give one", () => {
    const [gauge] = build({
      gauges: [chmi("a")],
      readings: { a: chmiReading() },
      pairs: [pair("a")],
      povodi: { "pla-61": fresh },
    }).gauges;
    expect(gauge!.reading!.flow).toBe(30);
    expect(gauge).not.toHaveProperty("flowFrom");
  });

  it("takes the Povodí's reading whole when ČHMÚ has none, without ČHMÚ's flood stages", () => {
    const [gauge] = build({
      gauges: [chmi("a")],
      pairs: [pair("a")],
      povodi: { "pla-61": { ...fresh, level: 450 } },
    }).gauges;
    expect(gauge!.reading).toEqual({
      measuredAt: fresh.measuredAt,
      flow: 85.17,
      level: 450,
      flowChange3h: null,
      levelChange3h: null,
      affected: false,
    });
    expect(gauge).toMatchObject({ state: "high", floodStage: null });
    expect(gauge!.flowFrom).toMatchObject({ source: "pla", level: true });
  });

  it("does not join values measured more than 6 hours apart", () => {
    const noFlow = chmiReading({ flow: null });
    const of = (measuredAt: string) =>
      build({
        gauges: [chmi("a")],
        readings: { a: noFlow },
        pairs: [pair("a")],
        povodi: { "pla-61": { ...fresh, measuredAt } },
      }).gauges[0]!;
    // An older one is left alone, a newer one replaces ČHMÚ's old reading.
    expect(of("2026-12-30T03:29:00.000Z").reading).toEqual(noFlow);
    expect(of("2026-12-30T15:31:00.000Z").reading).toMatchObject({
      measuredAt: "2026-12-30T15:31:00.000Z",
      level: 91,
    });
  });
});

describe("buildRivers, estimated comparison (river-status spec)", () => {
  const estimated = (flow: number, over: Partial<PovodiPair> = {}) =>
    build({
      gauges: [chmi("a", { curve: null })],
      readings: { a: chmiReading({ flow }) },
      pairs: [pair("a", over)],
      povodi: null,
    }).gauges[0]!;

  it("rates a gauge without a curve by the limits from Qa and Q355", () => {
    expect([3.02, 3.04, 11.02, 11.03].map((flow) => estimated(flow).state)).toEqual([
      "low",
      "usual",
      "usual",
      "high",
    ]);
    const { estimate } = estimated(5);
    expect(estimate!.low).toBe(3.03);
    expect(estimate!.high).toBe(11.02);
    expect(estimate!.source).toBe("pla");
  });

  it("does not rate with only one of the two numbers, or with nonsense", () => {
    for (const over of [{ q355: null }, { meanFlow: null }, { meanFlow: 1, q355: 2 }]) {
      expect(estimated(5, over)).toMatchObject({ state: "no-comparison" });
      expect(estimated(5, over)).not.toHaveProperty("estimate");
    }
  });
});

describe("buildRivers, gauges ČHMÚ does not have (river-map spec)", () => {
  const added = (over: Case = {}) =>
    build({
      added: [topelec],
      povodi: { "pvl-OTTO": { measuredAt: fresh.measuredAt, flow: 26.7, level: 260 } },
      ...over,
    }).gauges.at(-1)!;

  it("gives them a place, a source, an estimate and the Povodí's flood stage", () => {
    expect(added()).toMatchObject({
      id: "pvl-OTTO",
      slug: "otava-topelec",
      area: "vltavy",
      source: "pvl",
      url: "https://www.pvl.cz/portal/SaP/cz/pc/Mereni.aspx?id=OTTO&oid=2",
      meanFlow: 23.5,
      curve: null,
      flood: { by: "level", stages: [250, 300, null] },
      floodStage: 1,
      state: "high",
      reading: { flow: 26.7, level: 260, flowChange3h: null, levelChange3h: null },
    });
    expect(added().x).toBeGreaterThan(200);
    expect(added().y).toBeGreaterThan(300);
    expect(added()).not.toHaveProperty("flowFrom");
  });

  it("shows them without a reading before the first collection", () => {
    expect(added({ povodi: null })).toMatchObject({ reading: null, state: "no-comparison" });
  });

  it("puts them among the others by importance, never before a paddling river's ČHMÚ gauge", () => {
    const slugs = build({
      gauges: [
        chmi("otava-pisek", { river: "Otava", meanFlow: 22 }),
        chmi("otava-susice", { river: "Otava", meanFlow: 10 }),
        chmi("bilina-usti", { river: "Bílina", meanFlow: 6 }),
        chmi("bilina-most", { river: "Bílina", meanFlow: 1 }),
      ],
      added: [topelec, { ...topelec, id: "X", slug: "labe-x", river: "Labe", meanFlow: 3 }],
      paddling: ["Otava"],
    }).gauges.map((g) => g.slug);
    expect(slugs).toEqual([
      "otava-pisek",
      "otava-topelec",
      "otava-susice",
      "bilina-usti",
      "labe-x",
      "bilina-most",
    ]);
  });
});

describe("buildRivers with the repository's registries", () => {
  const json = (file: string): unknown => JSON.parse(readFileSync(`registry/${file}`, "utf8"));
  const registry = RiverRegistrySchema.parse(json("rivers.json"));
  const povodi = PovodiRegistrySchema.parse(json("povodi-gauges.json"));
  const paddling = PaddlingListSchema.parse(json("paddling-rivers.json"));
  const rivers = buildRivers({
    registry,
    readings: null,
    povodi: { registry: povodi, readings: null, paddling },
    now,
  });

  it("passes its schema and keeps ČHMÚ's gauges in their order", () => {
    expect(() => RiversSchema.parse(rivers)).not.toThrow();
    expect(rivers.gauges).toHaveLength(registry.gauges.length + povodi.gauges.length);
    expect(rivers.gauges.filter((g) => g.source === "chmi").map((g) => g.slug)).toEqual(
      [...registry.gauges].sort((a, b) => a.rank - b.rank).map((g) => g.slug),
    );
  });

  it("has no plant of the Vltava cascade that works part of the day", () => {
    const cascade = ["Orlík", "Kamýk", "Slapy", "Štěchovice", "Hněvkovice", "Kořensko"];
    const added = povodi.gauges.filter((g) => g.river === "Vltava").map((g) => g.name);
    for (const name of added) expect(cascade.some((dam) => name.includes(dam))).toBe(false);
  });

  it("agrees with ČHMÚ's usual flows on about 93 % of the days of a year", () => {
    const withCurve = registry.gauges.filter((g) => g.curve && g.meanFlow !== null);
    const shares = withCurve.map((g) => {
      const at = (days: number) => {
        const i = g.curve!.findIndex(([d]) => d >= days);
        const [d1, f1] = g.curve![i]!;
        if (d1 === days) return f1;
        const [d0, f0] = g.curve![i - 1]!;
        const log = (v: number) => Math.log(Math.max(v, 1e-4));
        return Math.exp(log(f0) + ((log(f1) - log(f0)) * (days - d0)) / (d1 - d0));
      };
      const limits = estimatedLimits(g.meanFlow, at(355)) ?? { low: 0, high: Infinity };
      const state = (flow: number, lo: number, hi: number) =>
        flow < lo ? "low" : flow > hi ? "high" : "usual";
      let same = 0;
      for (let d = 30; d <= 364; d++) {
        if (state(at(d), at(270), at(90)) === state(at(d), limits.low, limits.high)) same += 1;
      }
      return (same + 29) / 364;
    });
    const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
    expect(shares.length).toBeGreaterThan(400);
    expect(mean).toBeGreaterThan(0.92);
    expect(mean).toBeLessThan(0.95);
  });
});
