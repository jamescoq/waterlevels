import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { basinArea, buildBasins, pathToRings } from "../scripts/map/basins.ts";
import type { Feature, OsmWay } from "../scripts/map/sources.ts";
import {
  MAIN_RIVER_KM,
  components,
  joinLines,
  riverName,
  selectGauged,
  selectRivers,
} from "../scripts/map/vectors.ts";
import type { BasinShapes } from "../src/shared/basins.ts";
import type { MapGeometry } from "../src/shared/geometry.ts";
import { pathOf, type RiverDetail } from "../src/shared/river-detail.ts";
import { DESKTOP_MAP_WIDTH, mapFrame } from "../src/shared/projection.ts";
import type { Station } from "../src/shared/registry.ts";
import { RIVER_AREAS, RiverRegistrySchema } from "../src/shared/rivers.ts";

const root = join(import.meta.dirname, "..");
const asset = (file: string) => join(root, "public/map", file);

describe("committed map assets (tasks 7.1–7.3)", () => {
  const raw = readFileSync(asset("geometry.json"), "utf8");
  const geometry = JSON.parse(raw) as MapGeometry;
  const frame = mapFrame(DESKTOP_MAP_WIDTH);

  it("use the projection's 880 px frame", () => {
    expect(geometry.width).toBe(frame.width);
    expect(geometry.height).toBe(frame.height);
  });

  it("keep geometry.json under 150 KB gzipped", () => {
    expect(gzipSync(raw).length).toBeLessThan(150 * 1024);
  });

  it("contain a closed border and rivers of all three weights inside the frame", () => {
    expect(geometry.border).toMatch(/^M[\d. L]+Z/);
    for (const d of Object.values(geometry.rivers)) {
      expect(d.length).toBeGreaterThan(100);
      const numbers = d.match(/[\d.]+/g)!.map(Number);
      for (const [i, n] of numbers.entries()) {
        const limit = i % 2 === 0 ? geometry.width : geometry.height;
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(limit + 0.1);
      }
    }
  });

  it("place Praha, Brno and Ostrava where the projection puts them", () => {
    const city = (name: string) => geometry.cities.find((c) => c.name === name)!;
    const expected = {
      Praha: [14.42, 50.09],
      Brno: [16.61, 49.2],
      Ostrava: [18.28, 49.84],
    } as const;
    for (const [name, [lon, lat]] of Object.entries(expected)) {
      const p = frame.project(lon, lat);
      expect(Math.hypot(city(name).x - p.x, city(name).y - p.y), name).toBeLessThan(6);
    }
  });

  it.each(
    [880, 1760].flatMap((width) => [
      { name: `hillshade-${width}.webp`, width },
      { name: `hillshade-light-${width}.webp`, width },
    ]),
  )("keep $name within 300 KB at the frame's size", async ({ name, width }) => {
    const file = asset(name);
    expect(statSync(file).size).toBeLessThan(300 * 1024);
    const meta = await sharp(file).metadata();
    expect(meta.width).toBe(width);
    expect(meta.height).toBe(Math.round(mapFrame(width).height));
    expect(meta.hasAlpha).toBe(true);
  });
});

describe("river detail for the zoomed river map (river-map spec, Detail on zoom)", () => {
  const raw = readFileSync(asset("rivers-detail.json"), "utf8");
  const detail = JSON.parse(raw) as RiverDetail;
  const geometry = JSON.parse(readFileSync(asset("geometry.json"), "utf8")) as MapGeometry;
  const points = (d: string) => d.match(/[ML]/g)!.length;

  it("uses the frame of geometry.json", () => {
    expect(detail.schemaVersion).toBe(2);
    expect(detail.width).toBe(geometry.width);
    expect(detail.height).toBe(geometry.height);
  });

  it("stays under 200 KB gzipped", () => {
    expect(gzipSync(raw).length).toBeLessThan(200 * 1024);
  });

  it("draws the three weights with finer lines than geometry.json", () => {
    for (const weight of ["main", "tributary", "feeder"] as const) {
      expect(points(pathOf(detail.rivers[weight])), weight).toBeGreaterThan(
        points(geometry.rivers[weight]) * 1.5,
      );
    }
  });

  it("adds the smaller rivers that have a gauge, inside the frame", () => {
    expect(points(pathOf(detail.rivers.gauged))).toBeGreaterThan(1000);
    for (const d of Object.values(detail.rivers).map(pathOf)) {
      const numbers = d.match(/[\d.]+/g)!.map(Number);
      for (const [i, n] of numbers.entries()) {
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual((i % 2 === 0 ? detail.width : detail.height) + 0.1);
      }
    }
  });
});

describe("joining a river's stretches", () => {
  const line = (...at: number[]) => at.map((n): [number, number] => [n, n]);

  it("joins stretches that meet, whatever their order, and keeps the others apart", () => {
    const joined = joinLines([line(5, 9), line(2, 5), line(20, 21), line(1, 2)]);
    expect(joined.map((l) => l.map(([x]) => x)).sort((a, b) => a[0]! - b[0]!)).toEqual([
      [1, 2, 5, 9],
      [20, 21],
    ]);
  });

  it("ends on a river that closes into a ring", () => {
    expect(joinLines([line(1, 2), line(2, 1)])).toHaveLength(1);
  });
});

describe("basin outlines (river-map spec, Chosen basin)", () => {
  const raw = readFileSync(asset("basins.json"), "utf8");
  const shapes = JSON.parse(raw) as BasinShapes;
  const geometry = JSON.parse(readFileSync(asset("geometry.json"), "utf8")) as MapGeometry;
  const { gauges } = RiverRegistrySchema.parse(
    JSON.parse(readFileSync(join(root, "registry/rivers.json"), "utf8")),
  );
  const contains = (d: string, x: number, y: number) =>
    pathToRings(d).filter((ring) => {
      let inside = false;
      for (let i = 1; i < ring.length; i++) {
        const [[x1, y1], [x2, y2]] = [ring[i - 1]!, ring[i]!];
        if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
      }
      return inside;
    }).length %
      2 ===
    1;

  it("has the five areas of the menu in the frame of geometry.json, under 60 KB gzipped", () => {
    expect(shapes.width).toBe(geometry.width);
    expect(shapes.height).toBe(geometry.height);
    expect(Object.keys(shapes.areas)).toEqual([...RIVER_AREAS]);
    expect(gzipSync(raw).length).toBeLessThan(60 * 1024);
  });

  it("puts the gauges inside the outline of their own area, apart from the Labe itself", () => {
    // Gauges abroad and on the border line are in no outline. The lower Labe runs through the
    // watersheds of the areas Vltavy and Ohře, while all its gauges belong to Labe.
    const elsewhere = gauges
      .filter((g) => !contains(shapes.areas[g.area], g.x, g.y))
      .map((g) => ({
        gauge: `${g.river} – ${g.name}`,
        in: RIVER_AREAS.filter((area) => contains(shapes.areas[area], g.x, g.y)),
      }));
    expect(elsewhere.length).toBeLessThan(20);
    expect(elsewhere.filter((g) => g.in.length > 0).map((g) => g.gauge.split(" – ")[0])).toEqual(
      Array(4).fill("Labe"),
    );
  });
});

describe("joining watersheds into basins", () => {
  const square = (chp: string, lon: number, lat: number, size = 1): Feature => ({
    type: "Feature",
    properties: { chp_3: chp },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lon, lat],
          [lon, lat + size],
          [lon + size, lat + size],
          [lon + size, lat],
          [lon, lat],
        ],
      ],
    },
  });
  const frame = { width: 100, height: 100, project: (x: number, y: number) => ({ x, y }) };
  const all = [
    square("1-08-01", 10, 10, 10),
    square("1-08-02", 20, 10, 10),
    square("1-01-01", 30, 10, 10),
    square("1-13-01", 40, 10, 10),
    square("2-01-01", 50, 10, 10),
    square("4-10-01", 60, 10, 10),
  ];

  it("gives a watershed the area its gauges have", () => {
    expect(basinArea(square("1-09-03", 15, 49))).toBe("vltavy");
    expect(basinArea(square("2-04-07", 14.5, 50))).toBe("labe"); // Lužická Nisa
    expect(basinArea(square("2-04-02", 17, 50))).toBe("odry"); // Jeseníky
  });

  it("joins neighbours, cuts them at the border and drops specks", async () => {
    // The border leaves out the lower half, and only a speck of the last square.
    const { areas } = await buildBasins({
      frame,
      border: "M0 15L69 15L69 19.9L60.2 19.9L60.2 30L0 30Z",
      watersheds: all,
    });
    expect(pathToRings(areas.vltavy)).toHaveLength(1);
    const xs = pathToRings(areas.vltavy)[0]!.map((p) => p[0]);
    const ys = pathToRings(areas.vltavy)[0]!.map((p) => p[1]);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([
      10, 30, 15, 20,
    ]);
  });
});

// Synthetic rivers: a main river, a tributary flowing into it, and a feeder into the tributary.
const way = (id: number, name: string, points: [number, number][]): OsmWay => ({
  type: "way",
  id,
  tags: { name, waterway: "river" },
  geometry: points.map(([lon, lat]) => ({ lon, lat })),
});

/** A straight line of `km` kilometres eastwards along latitude 50. */
const eastwards = (fromLon: number, km: number): [number, number][] => [
  [fromLon, 50],
  [fromLon + km / 71.6, 50],
];

describe("river selection", () => {
  const main = way(1, "Hlavní", eastwards(14, MAIN_RIVER_KM + 10));
  const tributaryEnd: [number, number] = [14.5, 50];
  const tributary = way(2, "Přítok", [[14.5, 50.3], tributaryEnd]); // ~33 km, flows into the main river
  const feeder = way(3, "Potok", [
    [14.4, 50.35],
    [14.5, 50.3],
  ]); // flows into the tributary
  const elsewhere = way(4, "Potok", [
    [17, 49],
    [17.1, 49],
  ]); // a namesake far away
  const station = { id: "pvl-test", river: "Potok (PB)", lat: 50.34, lon: 14.41 } as Station;

  it("strips the portals' district codes from river names", () => {
    expect(riverName("Červený potok (BE)")).toBe("Červený potok");
    expect(riverName("Blanice (PI)")).toBe("Blanice");
    expect(riverName("Vltava")).toBe("Vltava");
  });

  it("keeps namesakes apart and finds each river's mouth", () => {
    const all = components([main, tributary, feeder, elsewhere]);
    expect(all.filter((c) => c.name === "Potok")).toHaveLength(2);
    expect(all.find((c) => c.name === "Přítok")!.mouths).toEqual([{ lon: 14.5, lat: 50 }]);
  });

  it("follows a reservoir's stream down to the main river (spec: tributaries meet their main river)", () => {
    const { chosen, report } = selectRivers(components([main, tributary, feeder, elsewhere]), [
      station,
    ]);
    const names = [...chosen.keys()]
      .map((c) => `${c.name}:${chosen.get(c)}:${c.ways[0]!.id}`)
      .sort();
    expect(names).toEqual(["Hlavní:1:1", "Potok:3:3", "Přítok:3:2"]);
    expect(report.connectors).toEqual(["Přítok"]);
    expect(report.feedersNotFound).toEqual([]);
  });

  it("reports a reservoir whose stream is not in the data", () => {
    const lost = { ...station, id: "pvl-lost", river: "Neznámý potok" } as Station;
    expect(selectRivers(components([main]), [lost]).report.feedersNotFound).toEqual([
      "pvl-lost (Neznámý potok)",
    ]);
  });
});

describe("rivers of the gauges (river detail)", () => {
  const main = way(1, "Hlavní", eastwards(14, MAIN_RIVER_KM + 10));
  // A stream with a gauge, its namesake far away, and the stream it flows into.
  const stream = way(5, "Olešnice", [
    [14.6, 50.2],
    [14.6, 50.1],
  ]);
  const namesake = way(6, "Olešnice", [
    [17, 49],
    [17.1, 49],
  ]);
  const receiver = way(7, "Bystřice", [
    [14.6, 50.1],
    [14.6, 50],
  ]); // flows into the main river
  const all = components([main, stream, namesake, receiver]);
  const drawn = new Set([main.id]);
  // Gauges are matched to the line's nodes; these stand about 1 km from one.
  const gauge = (river: string, lat: number, lon: number) => ({ slug: "g", river, lat, lon });
  const ids = (ways: OsmWay[]) => ways.map((w) => w.id).sort();

  it("adds the river a gauge stands on and follows it down to a drawn river", () => {
    const { ways, notFound } = selectGauged(all, drawn, [gauge("Olešnice", 50.11, 14.601)]);
    expect(ids(ways)).toEqual([5, 7]);
    expect(notFound).toEqual([]);
  });

  it("adds nothing for a gauge on a river that is drawn already", () => {
    expect(selectGauged(all, drawn, [gauge("Hlavní", 50, 14.5)]).ways).toEqual([]);
  });

  it("does not take a namesake far from the gauge", () => {
    const { ways, notFound } = selectGauged(all, drawn, [
      { ...gauge("Olešnice", 49.5, 15.5), slug: "olesnice-jinde" },
    ]);
    expect(ways).toEqual([]);
    expect(notFound).toEqual(["olesnice-jinde (Olešnice)"]);
  });

  it("finds a river by its second name in brackets", () => {
    const { ways } = selectGauged(all, drawn, [gauge("Kokorka (Olešnice)", 50.11, 14.601)]);
    expect(ids(ways)).toEqual([5, 7]);
  });

  it("skips gauges whose river ČHMÚ does not name", () => {
    const { ways, notFound } = selectGauged(all, drawn, [gauge("Tok neuveden", 50.11, 14.601)]);
    expect(ways).toEqual([]);
    expect(notFound).toEqual([]);
  });
});
