import { describe, expect, it } from "vitest";
import { assertUniqueSlugs, stationIdFromPath, stationPath, stationSlug } from "./pages.ts";
import { StationsFileSchema } from "./registry.ts";
import stations from "../../registry/stations.json" with { type: "json" };

const ids = ["pvl-orlik", "pod-slezska-harta", "pla-bedrichov"];

describe("station pages", () => {
  it("drops the source prefix from the id", () => {
    expect(stationSlug("pod-slezska-harta")).toBe("slezska-harta");
    expect(stationPath("pvl-orlik")).toBe("/nadrz/orlik/");
  });

  it("finds the station of a page, with or without the trailing slash", () => {
    expect(stationIdFromPath("/nadrz/slezska-harta/", ids)).toBe("pod-slezska-harta");
    expect(stationIdFromPath("/nadrz/orlik", ids)).toBe("pvl-orlik");
    expect(stationIdFromPath("/nadrz/neexistuje/", ids)).toBeNull();
    expect(stationIdFromPath("/", ids)).toBeNull();
    expect(stationIdFromPath("/metodika/", ids)).toBeNull();
  });

  it("refuses two stations on one page", () => {
    expect(() => assertUniqueSlugs(["pvl-orlik", "pla-orlik"])).toThrow(
      "Stations pvl-orlik and pla-orlik would share /nadrz/orlik/",
    );
  });

  it("gives every station in the registry its own page", () => {
    const registry = StationsFileSchema.parse(stations);
    expect(() => assertUniqueSlugs(registry.stations.map((s) => s.id))).not.toThrow();
  });
});
