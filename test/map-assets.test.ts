import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { OsmWay } from "../scripts/map/sources.ts";
import {
  MAIN_RIVER_KM,
  components,
  riverName,
  selectGauged,
  selectRivers,
} from "../scripts/map/vectors.ts";
import type { MapGeometry } from "../src/shared/geometry.ts";
import type { RiverDetail } from "../src/shared/river-detail.ts";
import { DESKTOP_MAP_WIDTH, mapFrame } from "../src/shared/projection.ts";
import type { Station } from "../src/shared/registry.ts";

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

  it.each([880, 1760])(
    "keep hillshade-%i.webp within 300 KB at the frame's size",
    async (width) => {
      const file = asset(`hillshade-${width}.webp`);
      expect(statSync(file).size).toBeLessThan(300 * 1024);
      const meta = await sharp(file).metadata();
      expect(meta.width).toBe(width);
      expect(meta.height).toBe(Math.round(mapFrame(width).height));
      expect(meta.hasAlpha).toBe(true);
    },
  );
});

describe("river detail for the zoomed river map (river-map spec, Detail on zoom)", () => {
  const raw = readFileSync(asset("rivers-detail.json"), "utf8");
  const detail = JSON.parse(raw) as RiverDetail;
  const geometry = JSON.parse(readFileSync(asset("geometry.json"), "utf8")) as MapGeometry;
  const points = (d: string) => d.match(/[ML]/g)!.length;

  it("uses the frame of geometry.json", () => {
    expect(detail.schemaVersion).toBe(1);
    expect(detail.width).toBe(geometry.width);
    expect(detail.height).toBe(geometry.height);
  });

  it("stays under 200 KB gzipped", () => {
    expect(gzipSync(raw).length).toBeLessThan(200 * 1024);
  });

  it("draws the three weights with finer lines than geometry.json", () => {
    for (const weight of ["main", "tributary", "feeder"] as const) {
      expect(points(detail.rivers[weight]), weight).toBeGreaterThan(
        points(geometry.rivers[weight]) * 1.5,
      );
    }
  });

  it("adds the smaller rivers that have a gauge, inside the frame", () => {
    expect(points(detail.rivers.gauged)).toBeGreaterThan(1000);
    for (const d of Object.values(detail.rivers)) {
      const numbers = d.match(/[\d.]+/g)!.map(Number);
      for (const [i, n] of numbers.entries()) {
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual((i % 2 === 0 ? detail.width : detail.height) + 0.1);
      }
    }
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
