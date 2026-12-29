import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { containsName, plausibleForBasin, sameName } from "../scripts/registry/coordinates.ts";
import { SOURCES } from "../src/scraper/sources.ts";
import { gaugesOf } from "../src/rivers/registry.ts";
import { OverridesFileSchema, StationsFileSchema } from "../src/shared/registry.ts";
import { DESKTOP_MAP_WIDTH, mapFrame } from "../src/shared/projection.ts";
import { PaddlingListSchema, RIVER_FRAME, RiverRegistrySchema } from "../src/shared/rivers.ts";

const read = (file: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, "../registry", file), "utf8"));

// The committed registry files (tasks 4.1–4.4).
describe("registry/stations.json", () => {
  const file = StationsFileSchema.parse(read("stations.json"));

  it("validates against its schema", () => {
    expect(file.stations.length).toBeGreaterThan(100);
  });

  it("gives every station a portal id, a source URL and an explicit value for every level", () => {
    for (const s of file.stations) {
      expect(s.sourceUrl, s.id).toContain(
        `id=${encodeURIComponent(s.portalId.id)}&oid=${s.portalId.oid}`,
      );
      expect(Object.keys(s.levels).sort(), s.id).toEqual([
        "crest",
        "maxRetention",
        "permanent",
        "spillway",
        "storage",
      ]);
    }
  });

  it("uses each source's own basin and portal", () => {
    for (const s of file.stations) {
      const source = SOURCES.find((src) => src.code === s.source)!;
      expect(s.basin, s.id).toBe(source.basin);
      expect(s.sourceUrl.startsWith(source.baseUrl), s.id).toBe(true);
    }
  });

  it("places every station that has coordinates inside Czechia and its own basin", () => {
    for (const s of file.stations.filter((s) => s.lat !== null)) {
      expect(plausibleForBasin(s, s.lat!, s.lon!), `${s.id} at ${s.lat}, ${s.lon}`).toBe(true);
      expect(s.coordinateSource, s.id).toMatch(
        /^(wikidata:Q\d+|osm:(node|way|relation)\/\d+|manual)$/,
      );
    }
  });

  // Equal is allowed: Nové Mlýny's middle basin is held at its permanent level (170.00 m).
  it("keeps the storage level between the permanent pool and the crest", () => {
    // Published inconsistently on 2026-11-22 (storage 315 m, permanent pool 316 m); the station
    // also publishes no measurements.
    const known = new Set(["pvl-plzen-struncovy-sady"]);
    for (const s of file.stations.filter((s) => !known.has(s.id))) {
      const { crest, storage, permanent } = s.levels;
      if (storage !== null && permanent !== null)
        expect(storage, s.id).toBeGreaterThanOrEqual(permanent);
      if (storage !== null && crest !== null) expect(storage, s.id).toBeLessThan(crest);
    }
  });

  it("records purpose tags as a list on every station", () => {
    for (const s of file.stations) expect(Array.isArray(s.purposes), s.id).toBe(true);
  });
});

describe("registry/overrides.json", () => {
  it("validates against its schema and names only known stations", () => {
    const overrides = OverridesFileSchema.parse(read("overrides.json"));
    const ids = new Set(StationsFileSchema.parse(read("stations.json")).stations.map((s) => s.id));
    for (const id of Object.keys(overrides)) expect(ids.has(id), id).toBe(true);
  });
});

describe("coordinate matching helpers", () => {
  it("matches names regardless of generic words, order and diacritics", () => {
    expect(sameName("vodní nádrž Slezská Harta", "VD Slezská Harta")).toBe(true);
    expect(sameName("Přehradní hráz Šance", "VD Šance")).toBe(true);
    expect(sameName("Vodní nádrž Křižanovice II", "Křižanovice")).toBe(false);
  });

  it("accepts a found name that contains all words of the wanted one", () => {
    expect(containsName("Přísečnice - vodní nádrž", "VD Přísečnice")).toBe(true);
    expect(containsName("Nové Mlýny – horní nádrž", "VD Nové Mlýny - Horní nádrž")).toBe(true);
    expect(containsName("Hubenov", "VD Hubenov nádrž dolní")).toBe(false);
  });

  it("rejects points in the wrong part of the country", () => {
    // Slezská Harta (Odra) placed in Bohemia would be a mismatch.
    expect(plausibleForBasin({ source: "pod" }, 49.91, 17.51)).toBe(true);
    expect(plausibleForBasin({ source: "pod" }, 49.91, 14.5)).toBe(false);
    expect(plausibleForBasin({ source: "pvl" }, 52.5, 14.5)).toBe(false);
  });
});

// The committed river registry (add-river-map, tasks 1.3–1.4).
describe("registry/rivers.json", () => {
  const registry = RiverRegistrySchema.parse(read("rivers.json"));
  const paddling = PaddlingListSchema.parse(read("paddling-rivers.json"));

  it("validates against its schema and ranks the gauges 0…n−1 in file order", () => {
    expect(registry.gauges.length).toBeGreaterThan(500);
    expect(registry.gauges.map((g) => g.rank)).toEqual(registry.gauges.map((_, i) => i));
  });

  it("gives every gauge its own address, station number and file", () => {
    for (const key of ["slug", "id", "objId"] as const) {
      expect(new Set(registry.gauges.map((g) => g[key])).size, key).toBe(registry.gauges.length);
    }
  });

  it("places every gauge inside the map frame, which is the projection's", () => {
    const frame = mapFrame(DESKTOP_MAP_WIDTH);
    expect(RIVER_FRAME).toEqual({ width: frame.width, height: frame.height });
    for (const g of registry.gauges) {
      expect(g.x, g.slug).toBeGreaterThan(0);
      expect(g.x, g.slug).toBeLessThan(RIVER_FRAME.width);
      expect(g.y, g.slug).toBeGreaterThan(0);
      expect(g.y, g.slug).toBeLessThan(RIVER_FRAME.height);
    }
  });

  it("starts with one gauge of every paddling river, the Vltava at Vyšší Brod", () => {
    const first = registry.gauges.slice(0, paddling.rivers.length);
    expect(new Set(first.map((g) => g.river)).size).toBe(paddling.rivers.length);
    expect(first.find((g) => g.river === "Vltava")?.name).toBe("Vyšší Brod");
    for (const entry of paddling.rivers) {
      expect(gaugesOf(entry, registry.gauges).length, entry.river).toBeGreaterThan(0);
    }
  });

  it("links only to ČHMÚ's pages", () => {
    for (const g of registry.gauges) {
      if (g.url !== null) expect(g.url, g.slug).toMatch(/^https:\/\/hydro\.chmi\.cz\//);
    }
  });
});
