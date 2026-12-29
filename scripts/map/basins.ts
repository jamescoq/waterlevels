/**
 * The outlines of the basin menu's five areas: ČHMÚ's 3rd-order watersheds, joined by the rule
 * that gives every gauge its area (areaOf), clipped to the drawn border.
 */
import mapshaper from "mapshaper";
import type { Feature } from "./sources.ts";
import { areaOf } from "../../src/rivers/registry.ts";
import type { BasinShapes } from "../../src/shared/basins.ts";
import { RIVER_AREAS, type RiverArea } from "../../src/shared/rivers.ts";

type Point = [number, number];

/** Simplification in px of the frame: about 1 px on screen at the largest zoom. */
const BASIN_INTERVAL = 0.15;
/** Slivers between neighbouring watersheds that are closed when they are joined, in px². */
const SLIVER = 0.5;
/** Pieces cut off by the border that are too small to mean anything on the map, in px². */
const SMALLEST_PIECE = 5;

const ringsOf = (geometry: { type: string; coordinates: unknown }): number[][][][] =>
  geometry.type === "Polygon"
    ? [geometry.coordinates as number[][][]]
    : (geometry.coordinates as number[][][][]);

const fmt = (n: number) => String(Number(n.toFixed(1)));

const ringArea = (ring: Point[]) =>
  Math.abs(
    ring.reduce((sum, [x, y], i) => {
      const [nx, ny] = ring[(i + 1) % ring.length]!;
      return sum + x * ny - nx * y;
    }, 0) / 2,
  );

/** "M1 2L3 4Z…" as polygons of one ring each. */
export function pathToRings(d: string): Point[][] {
  return d
    .split("Z")
    .filter((ring) => ring !== "")
    .map((ring) => {
      const n = ring.match(/-?[\d.]+/g)!.map(Number);
      const points: Point[] = [];
      for (let i = 0; i < n.length; i += 2) points.push([n[i]!, n[i + 1]!]);
      const [first, last] = [points[0]!, points.at(-1)!];
      if (first[0] !== last[0] || first[1] !== last[1]) points.push([...first]);
      return points;
    });
}

/** The menu's area of one watershed, by its number (chp_3, "1-08-02") and its middle. */
export function basinArea(feature: Feature): RiverArea {
  const lons = ringsOf(feature.geometry!).flatMap((polygon) => polygon[0]!.map((p) => p[0]!));
  const middle =
    (lons.reduce((a, b) => Math.min(a, b)) + lons.reduce((a, b) => Math.max(a, b))) / 2;
  return areaOf(String(feature.properties.chp_3), "", middle);
}

export async function buildBasins(input: {
  frame: {
    width: number;
    height: number;
    project(lon: number, lat: number): { x: number; y: number };
  };
  /** The border of geometry.json, so the basins end exactly at the drawn line. */
  border: string;
  watersheds: Feature[];
}): Promise<BasinShapes> {
  const { frame } = input;
  const project = ([lon, lat]: number[]): Point => {
    const p = frame.project(lon!, lat!);
    return [p.x, p.y];
  };
  const files = {
    "basins.json": {
      type: "FeatureCollection",
      features: input.watersheds
        .filter((f) => f.geometry !== null)
        .map((f) => ({
          type: "Feature",
          properties: { area: basinArea(f) },
          geometry: {
            type: "MultiPolygon",
            coordinates: ringsOf(f.geometry!).map((polygon) =>
              polygon.map((ring) => ring.map(project)),
            ),
          },
        })),
    },
    "border.json": {
      type: "Feature",
      properties: {},
      geometry: {
        type: "MultiPolygon",
        coordinates: pathToRings(input.border).map((ring) => [ring]),
      },
    },
  };
  const out = await mapshaper.applyCommands(
    [
      "-i basins.json border.json combine-files",
      `-dissolve2 area target=basins gap-fill-area=${SLIVER}`,
      `-simplify interval=${BASIN_INTERVAL} keep-shapes target=basins`,
      "-clip target=basins border",
      "-o format=geojson geojson-type=FeatureCollection precision=0.1 target=basins",
    ].join(" "),
    files,
  );
  const joined = JSON.parse(String(out["basins.json"])) as {
    features: { properties: { area: RiverArea }; geometry: Feature["geometry"] }[];
  };
  const path = (area: RiverArea) => {
    const geometry = joined.features.find((f) => f.properties.area === area)?.geometry;
    if (!geometry) throw new Error(`No watershed belongs to the area "${area}"`);
    // Outer rings only: the holes in the source are opencast mines without an outflow.
    return ringsOf(geometry)
      .map((polygon) => polygon[0]!.slice(0, -1) as Point[])
      .filter((ring) => ringArea(ring) >= SMALLEST_PIECE)
      .map((ring) => `M${ring.map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join("L")}Z`)
      .join("");
  };
  return {
    schemaVersion: 1,
    width: frame.width,
    height: frame.height,
    areas: Object.fromEntries(
      RIVER_AREAS.map((area) => [area, path(area)]),
    ) as BasinShapes["areas"],
  };
}
