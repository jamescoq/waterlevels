import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RiverRegistrySchema, type RiverGauge, type RiverRegistry } from "../shared/rivers.ts";
import {
  PovodiRegistrySchema,
  type PovodiGauge,
  type PovodiPair,
  type PovodiRegistry,
} from "../shared/povodi.ts";
import { checkPovodiRegistry, requirePovodiRegistry } from "./povodi-registry.ts";

const json = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

const chmi = (slug: string, meanFlow: number | null): RiverGauge => ({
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
  url: null,
  meanFlow,
  curve: null,
  flood: null,
  rank: 0,
});
const rivers = (...gauges: RiverGauge[]): RiverRegistry => ({
  schemaVersion: 1,
  builtAt: "2026-12-30T10:00:00.000Z",
  gauges,
});
const pair = (id: string, gauge: string, over: Partial<PovodiPair> = {}): PovodiPair => ({
  source: "pla",
  id,
  oid: "1",
  gauge,
  meanFlow: 10,
  q355: 1,
  ...over,
});
const added = (id: string, slug: string): PovodiGauge => ({
  source: "pla",
  id,
  oid: "1",
  slug,
  river: "Labe",
  name: "Hostinné",
  lat: 50.5,
  lon: 15.7,
  place: "mze",
  meanFlow: 6,
  q355: 1,
  flood: null,
});
const povodi = (over: Partial<PovodiRegistry>): PovodiRegistry => ({
  schemaVersion: 1,
  builtAt: "2026-12-30T10:00:00.000Z",
  pairs: [],
  gauges: [],
  ignored: [],
  ...over,
});

describe("checkPovodiRegistry (river-data-collection spec, Registry of Povodí gauges)", () => {
  it("accepts the registry of the repository", () => {
    const registry = PovodiRegistrySchema.parse(json("registry/povodi-gauges.json"));
    expect(
      checkPovodiRegistry(registry, RiverRegistrySchema.parse(json("registry/rivers.json"))),
    ).toEqual([]);
    expect(registry.gauges.length).toBeGreaterThan(100);
    expect(registry.pairs.length).toBeGreaterThan(350);
  });

  it("names both gauges of a pair whose mean flows are far apart", () => {
    const wrong = povodi({ pairs: [pair("65", "labe-usti-nad-labem", { meanFlow: 46.5 })] });
    const [problem, ...rest] = checkPovodiRegistry(wrong, rivers(chmi("labe-usti-nad-labem", 271)));
    expect(problem).toMatch(/pla 65.*labe-usti-nad-labem.*0\.17/);
    expect(rest).toEqual([]);
  });

  it("accepts such a pair with a written reason, and a pair without mean flows", () => {
    const registry = povodi({
      pairs: [
        pair("1", "a", { reason: "same place by the official coordinates" }),
        pair("2", "b"),
        pair("3", "c", { meanFlow: null }),
      ],
    });
    expect(
      checkPovodiRegistry(registry, rivers(chmi("a", 1), chmi("b", null), chmi("c", 5))),
    ).toEqual([]);
  });

  it("finds a ČHMÚ gauge claimed twice and one that does not exist", () => {
    const registry = povodi({ pairs: [pair("1", "a"), pair("2", "a"), pair("3", "gone")] });
    const problems = checkPovodiRegistry(registry, rivers(chmi("a", 10)));
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/"a".*pla 1.*pla 2/);
    expect(problems[1]).toMatch(/pla 3.*"gone"/);
  });

  it("finds an address used twice and a station listed twice", () => {
    const registry = povodi({
      gauges: [added("1", "labe-hostinne"), added("2", "labe-hostinne"), added("3", "a")],
      ignored: [{ source: "pla", id: "3", oid: "1", reason: "no flow" }],
    });
    const problems = checkPovodiRegistry(registry, rivers(chmi("a", 10)));
    expect(problems).toHaveLength(3);
    expect(problems.join("\n")).toMatch(/address "labe-hostinne"/);
    expect(problems.join("\n")).toMatch(/address "a"/);
    expect(problems.join("\n")).toMatch(/pla 3 is listed twice/);
  });
});

describe("requirePovodiRegistry, which the build calls", () => {
  const rivers = RiverRegistrySchema.parse(json("registry/rivers.json"));
  const povodi = PovodiRegistrySchema.parse(json("registry/povodi-gauges.json"));

  it("lets the checked registry through", () => {
    expect(requirePovodiRegistry(povodi, rivers)).toBe(povodi);
  });

  it("stops the build on a repeated address and says which", () => {
    const [first] = povodi.gauges;
    const wrong = { ...povodi, gauges: [...povodi.gauges, { ...first!, id: "x" }] };
    expect(() => requirePovodiRegistry(wrong, rivers)).toThrow(first!.slug);
  });
});
