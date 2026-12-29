import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  parseCurve,
  parseGaugeDetails,
  parseGaugeList,
  type ChmiCurve,
  type ChmiGauge,
  type ChmiGaugeDetails,
} from "./chmi.ts";
import { areaOf, buildRiverRegistry } from "./registry.ts";
import { RiverRegistrySchema, type PaddlingList } from "../shared/rivers.ts";

const fixtures = join(import.meta.dirname, "../../test/fixtures/chmi");
const fixture = async (path: string): Promise<unknown> =>
  JSON.parse(await readFile(join(fixtures, path), "utf8"));

let gauges: ChmiGauge[];
let details: Map<string, ChmiGaugeDetails>;
let curves: Map<string, ChmiCurve | null>;
const builtAt = "2026-12-29T10:00:00.000Z";

beforeAll(async () => {
  gauges = parseGaugeList(await fixture("meta1.json"));
  details = parseGaugeDetails(await fixture("meta3.json"));
  curves = new Map();
  for (const objId of ["0-203-1-001000", "0-203-1-165000", "0-203-1-109000"]) {
    curves.set(objId, parseCurve(await fixture(`mdq/CHAR_MDQ_${objId}.json`)));
  }
});

const paddling = (...rivers: PaddlingList["rivers"]): PaddlingList => ({
  schemaVersion: 1,
  rivers,
});
const build = (list: PaddlingList, from: ChmiGauge[] = gauges) =>
  buildRiverRegistry({ gauges: from, details, curves, paddling: list, builtAt });
const names = (list: PaddlingList) => build(list).gauges.map((g) => g.name);

// design.md, Decision 3: the five areas from ČHMÚ's hydrological order number.
describe("areaOf", () => {
  it.each([
    ["1-01-01-0051", "Labe", 15.6, "labe"],
    ["1-05-02-0010", "Jizera", 15.2, "labe"],
    ["1-06-01-1213", "Vltava", 14.3, "vltavy"],
    ["1-12-01-0050", "Vltava", 14.4, "vltavy"],
    ["1-13-01-0010", "Ohře", 12.4, "ohre"],
    ["1-14-01-0100", "Bílina", 13.7, "ohre"],
    ["1-15-01-0010", "Flájský potok", 13.6, "ohre"],
    // The Labe itself is always Labe, also where its tributaries belong to Ohře.
    ["1-14-04-0010", "Labe", 14.2, "labe"],
    ["1-13-05-0010", "Labe", 14.1, "labe"],
    ["2-01-01-0010", "Odra", 17.9, "odry"],
    ["2-03-01-0010", "Olše", 18.6, "odry"],
    // 2-04 holds the Lužická Nisa in the west and the Jeseníky streams in the east.
    ["2-04-07-0070", "Lužická Nisa", 15.1, "labe"],
    ["2-04-04-0810", "Bělá", 17.2, "odry"],
    ["4-02-01-0050", "Řezná", 13.2, "vltavy"],
    ["4-10-02-0420", "Moravská Sázava", 16.8, "moravy"],
    ["4-21-01-0010", "Vlára", 18.0, "moravy"],
  ])("%s %s → %s", (hlgp4, river, lon, area) => {
    expect(areaOf(hlgp4, river, lon)).toBe(area);
  });

  it("names a number it does not know", () => {
    expect(() => areaOf("3-01-01-0010", "Neznámá", 15)).toThrow(/3-01-01-0010/);
    expect(() => areaOf("", "Neznámá", 15)).toThrow(/Neznámá/);
  });
});

describe("buildRiverRegistry", () => {
  it("builds a registry that passes its schema", () => {
    const registry = build(paddling());
    expect(() => RiverRegistrySchema.parse(registry)).not.toThrow();
    expect(registry.gauges).toHaveLength(12);
    expect(registry.builtAt).toBe(builtAt);
  });

  it("joins the gauge list, the details and the curve", () => {
    const kacov = build(paddling()).gauges.find((g) => g.slug === "sazava-kacov");
    expect(kacov).toMatchObject({
      id: "165000",
      objId: "0-203-1-165000",
      river: "Sázava",
      name: "Kácov",
      area: "vltavy",
      flood: { by: "level", stages: [240, 290, 380] },
    });
    expect(kacov?.url).toMatch(/^https:\/\/hydro\.chmi\.cz\//);
    expect(kacov?.curve).toHaveLength(13);
    // In the 880 × 505.4 frame, south-east of Prague.
    expect(kacov?.x).toBeGreaterThan(300);
    expect(kacov?.x).toBeLessThan(450);
    expect(kacov?.y).toBeGreaterThan(200);
    expect(kacov?.y).toBeLessThan(330);
  });

  it("takes the mean flow from the curve file and else from the gauge details", () => {
    const registry = build(paddling());
    expect(registry.gauges.find((g) => g.name === "Špindlerův Mlýn")?.meanFlow).toBe(2.3);
    const chuchle = registry.gauges.find((g) => g.name === "Praha - Chuchle");
    expect(chuchle).toMatchObject({ meanFlow: 134, curve: null });
    expect(registry.gauges.find((g) => g.name === "Humenice")?.meanFlow).toBeNull();
  });

  // Review focus 3.
  it("names a gauge without a river by itself", () => {
    const gauge = build(paddling()).gauges.find((g) => g.name === "Šumperk náhon");
    expect(gauge).toMatchObject({ river: "Tok neuveden", slug: "sumperk-nahon", area: "moravy" });
  });

  it("ranks by mean flow, gauges without one last, when no river is listed", () => {
    expect(names(paddling())).toEqual([
      "Děčín",
      "Praha - Chuchle",
      "Vyšší Brod",
      "Kácov",
      "Lupěné",
      "Špindlerův Mlýn",
      "Jeseník",
      "Proseč nad Nisou",
      "Chotěvice",
      "Leopoldschlag",
      "Humenice",
      "Šumperk náhon",
    ]);
    expect(build(paddling()).gauges.map((g) => g.rank)).toEqual([...Array(12).keys()]);
  });

  it("puts one gauge of each paddling river first, then their other gauges, then the rest", () => {
    const list = paddling(
      { river: "Bělá", gauges: ["Jeseník"] },
      { river: "Sázava" },
      { river: "Vltava" },
    );
    expect(names(list).slice(0, 6)).toEqual([
      "Praha - Chuchle",
      "Kácov",
      "Jeseník",
      "Vyšší Brod",
      "Děčín",
      "Lupěné",
    ]);
  });

  it("shows the gauge an entry names first", () => {
    const list = paddling({ river: "Vltava", first: "Vyšší Brod" }, { river: "Sázava" });
    expect(names(list).slice(0, 4)).toEqual(["Vyšší Brod", "Kácov", "Praha - Chuchle", "Děčín"]);
  });

  it("fails on a paddling entry that matches no gauge", () => {
    expect(() => build(paddling({ river: "Sazava" }))).toThrow(/Sazava/);
    expect(() => build(paddling({ river: "Bělá", gauges: ["Jeseník", "Mikulovice"] }))).toThrow(
      /Mikulovice/,
    );
    expect(() => build(paddling({ river: "Vltava", first: "Zbraslav" }))).toThrow(/Zbraslav/);
  });

  it("fails on two gauges with the same address", () => {
    const twin = { ...gauges.find((g) => g.name === "Kácov")!, id: "999999" };
    expect(() => build(paddling(), [...gauges, twin])).toThrow(/sazava-kacov/);
  });

  it("fails on a gauge that ČHMÚ's detail list lacks", () => {
    const stray = { ...gauges[0]!, objId: "0-203-1-999999", id: "999999", name: "Nikde" };
    expect(() => build(paddling(), [...gauges, stray])).toThrow(/Nikde/);
  });
});
