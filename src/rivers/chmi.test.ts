import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCurve, parseGaugeDetails, parseGaugeList, parseReading } from "./chmi.ts";

const fixtures = join(import.meta.dirname, "../../test/fixtures/chmi");
const fixture = async (path: string): Promise<unknown> =>
  JSON.parse(await readFile(join(fixtures, path), "utf8"));

type Point = [time: string, value: number | null, affected?: number];
/** A day's file in ČHMÚ's shape. Times are "HH:MM" on 2026-12-29 UTC. */
const file = (series: Record<string, Point[]>) => ({
  objList: [
    {
      objID: "0-203-1-001000",
      tsList: Object.entries(series).map(([tsConID, points]) => ({
        tsConID,
        unit: tsConID === "H" ? "CM" : "M3_S",
        tsData: points.map(([time, value, affected = 0]) => ({
          dt: `2026-12-29T${time}:00Z`,
          value,
          affected,
        })),
      })),
    },
  ],
});

describe("parseReading", () => {
  it("takes the newest level and flow with their time", () => {
    const reading = parseReading(
      file({
        H: [
          ["09:20", 104],
          ["09:30", 103],
        ],
        Q: [
          ["09:20", 2.7],
          ["09:30", 2.65995],
        ],
      }),
    );
    expect(reading).toEqual({
      measuredAt: "2026-12-29T09:30:00.000Z",
      flow: 2.65995,
      level: 103,
      flowChange3h: null,
      levelChange3h: null,
      affected: false,
    });
  });

  it("gives the change against the value 3 hours before the newest one", () => {
    const reading = parseReading(
      file({
        H: [
          ["06:00", 90],
          ["06:20", 101],
          ["06:30", 102],
          ["09:30", 106],
        ],
        Q: [
          ["06:40", 2.5],
          ["09:30", 2.62],
        ],
      }),
    );
    expect(reading?.levelChange3h).toBe(4);
    expect(reading?.flowChange3h).toBeCloseTo(0.12, 5);
  });

  it("gives no change when the file starts under 2,5 hours before the newest value", () => {
    const reading = parseReading(
      file({
        H: [
          ["08:30", 100],
          ["09:30", 106],
        ],
        Q: [
          ["07:10", 2],
          ["09:30", 2.6],
        ],
      }),
    );
    expect(reading?.levelChange3h).toBeNull();
    expect(reading?.flowChange3h).toBeNull();
  });

  it("stores a gauge with a level only", () => {
    const reading = parseReading(file({ H: [["09:30", 20.8]], Q: [] }));
    expect(reading).toMatchObject({ level: 20.8, flow: null, flowChange3h: null });
    expect(parseReading(file({ H: [["09:30", 20.8]] }))).toMatchObject({ level: 20.8, flow: null });
  });

  // Review focus 1: the series end at different times.
  it("drops a series that ends more than 60 minutes before the other", () => {
    const reading = parseReading(
      file({
        H: [
          ["04:30", 80],
          ["09:30", 88],
        ],
        Q: [
          ["04:30", 1.9],
          ["07:30", 2.1],
        ],
      }),
    );
    expect(reading).toMatchObject({
      measuredAt: "2026-12-29T09:30:00.000Z",
      level: 88,
      flow: null,
      flowChange3h: null,
    });
  });

  it("keeps a series that ends up to 60 minutes before the other", () => {
    const reading = parseReading(file({ H: [["09:30", 88]], Q: [["08:30", 2.1]] }));
    expect(reading).toMatchObject({ measuredAt: "2026-12-29T09:30:00.000Z", level: 88, flow: 2.1 });
  });

  it("treats a missing value and a negative flow as absent", () => {
    const reading = parseReading(
      file({
        H: [
          ["09:20", 88],
          ["09:30", null],
        ],
        Q: [
          ["09:20", 2.1],
          ["09:30", -1],
        ],
      }),
    );
    expect(reading).toMatchObject({ measuredAt: "2026-12-29T09:20:00.000Z", level: 88, flow: 2.1 });
  });

  it("carries ČHMÚ's affected flag of either newest value", () => {
    expect(parseReading(file({ H: [["09:30", 88, 1]], Q: [["09:30", 2.1]] }))?.affected).toBe(true);
    expect(
      parseReading(
        file({
          H: [
            ["09:20", 88, 1],
            ["09:30", 88],
          ],
        }),
      )?.affected,
    ).toBe(false);
  });

  it("ignores forecasts and water temperature", () => {
    const reading = parseReading(
      file({ H: [["09:30", 88]], Q_F: [["23:00", 9]], H_F: [["23:00", 300]], TH: [["09:40", 4]] }),
    );
    expect(reading).toMatchObject({
      measuredAt: "2026-12-29T09:30:00.000Z",
      level: 88,
      flow: null,
    });
  });

  it("returns null for a file without values", () => {
    expect(parseReading(file({ H: [], Q: [] }))).toBeNull();
    expect(parseReading({ objList: [] })).toBeNull();
  });

  it("rejects a file of another shape", () => {
    expect(() => parseReading({ error: "not found" })).toThrow();
    expect(() => parseReading("<html>")).toThrow();
  });

  it("reads every saved file", async () => {
    const names = await readdir(join(fixtures, "now"));
    expect(names).toHaveLength(12);
    for (const name of names) {
      const reading = parseReading(await fixture(`now/${name}`));
      expect(reading?.measuredAt, name).toMatch(/^2026-12-29T/);
      expect(reading?.level, name).not.toBeNull();
    }
    // Stropnice – Humenice publishes a level only.
    expect(parseReading(await fixture("now/0-203-1-113400.json"))).toMatchObject({
      level: 20.8,
      flow: null,
    });
  });
});

describe("parseGaugeList", () => {
  it("reads names, position and flood thresholds", async () => {
    const gauges = parseGaugeList(await fixture("meta1.json"));
    expect(gauges).toHaveLength(12);
    expect(gauges.find((g) => g.id === "001000")).toEqual({
      objId: "0-203-1-001000",
      id: "001000",
      name: "Špindlerův Mlýn",
      river: "Labe",
      lat: 50.7231692,
      lon: 15.5980379,
      flood: { by: "level", stages: [165, 200, 220] },
    });
  });

  it("takes the thresholds of the kind ČHMÚ names", async () => {
    const gauges = parseGaugeList(await fixture("meta1.json"));
    expect(gauges.find((g) => g.name === "Chotěvice")?.flood).toEqual({
      by: "flow",
      stages: [11.5, 17.6, 25.3],
    });
  });

  it("keeps an empty river name and gives no flood stages without thresholds", async () => {
    const gauges = parseGaugeList(await fixture("meta1.json"));
    expect(gauges.find((g) => g.name === "Šumperk náhon")?.river).toBe("");
    for (const g of gauges) {
      if (g.flood) {
        expect(
          g.flood.stages.some((s) => s !== null),
          g.name,
        ).toBe(true);
      }
    }
  });

  it("rejects a list without the columns it needs", () => {
    expect(() =>
      parseGaugeList({ data: { data: { header: "objID,DBC", values: [["a", "b"]] } } }),
    ).toThrow(/STATION_NAME/);
  });
});

describe("parseGaugeDetails", () => {
  it("reads hydrological order, mean flow and the ČHMÚ page by objID", async () => {
    const details = parseGaugeDetails(await fixture("meta3.json"));
    expect(details.get("0-203-1-165000")).toEqual({
      hlgp4: "1-09-03-0130",
      qa: 12.7,
      url: expect.stringMatching(/^https:\/\/hydro\.chmi\.cz\/hpps\//),
    });
    expect(details.get("0-203-1-351000")?.qa).toBeNull();
  });
});

describe("parseCurve", () => {
  it("reads the 13 points and the mean flow", async () => {
    const result = parseCurve(await fixture("mdq/CHAR_MDQ_0-203-1-001000.json"));
    expect(result?.meanFlow).toBe(2.3);
    expect(result?.curve).toHaveLength(13);
    expect(result?.curve[0]).toEqual([30, 5.43]);
    expect(result?.curve.at(-1)).toEqual([364, 0.259]);
  });

  it("returns null when the file holds no curve", () => {
    expect(parseCurve({ objID: "x", charList: [] })).toBeNull();
  });
});
