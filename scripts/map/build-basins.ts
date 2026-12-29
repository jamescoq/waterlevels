/**
 * Builds the outlines of the river map's basins:
 *
 *   pnpm map:basins     writes public/map/basins.json
 *
 * Apart from pnpm map:build, because it only reads the committed geometry.json. The download is
 * cached in .cache/map-sources/. See scripts/map/README.md for the source and its licence.
 */
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { buildBasins } from "./basins.ts";
import { watersheds } from "./sources.ts";
import type { MapGeometry } from "../../src/shared/geometry.ts";
import { DESKTOP_MAP_WIDTH, mapFrame } from "../../src/shared/projection.ts";

const OUT = "public/map/basins.json";

const geometry = JSON.parse(await readFile("public/map/geometry.json", "utf8")) as MapGeometry;
const { features } = await watersheds();
const shapes = await buildBasins({
  frame: mapFrame(DESKTOP_MAP_WIDTH),
  border: geometry.border,
  watersheds: features,
});
const json = JSON.stringify(shapes);
await writeFile(OUT, json);
console.log(
  `${OUT} ${Math.round(json.length / 1024)} KB (${Math.round(gzipSync(json).length / 1024)} KB gzipped), ` +
    `${features.length} watersheds; rings: ` +
    Object.entries(shapes.areas)
      .map(([area, d]) => `${area} ${d.split("Z").length - 1}`)
      .join(", "),
);
