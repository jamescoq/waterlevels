/**
 * Builds the map assets (tasks 7.1–7.3):
 *
 *   pnpm map:build
 *
 *   public/map/geometry.json      border, rivers in three weights, cities (880 px frame)
 *   public/map/rivers-detail.json finer rivers and the gauges' smaller rivers, for the zoomed river map
 *   public/map/hillshade-880.webp  and  hillshade-1760.webp (for high-DPI screens)
 *   public/map/hillshade-light-880.webp  and  hillshade-light-1760.webp (light mode)
 *
 * Downloads are cached in .cache/map-sources/, so a rerun uses no network and reproduces the
 * committed files. See scripts/map/README.md for sources, licences and credits.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { PALETTES, renderHillshade } from "./hillshade.ts";
import { demMosaic, naturalEarth, osmRivers, osmWaterwaysNamed } from "./sources.ts";
import { buildGeometry, gaugeRiverNames, riverName } from "./vectors.ts";
import { DESKTOP_MAP_WIDTH, mapFrame } from "../../src/shared/projection.ts";
import { PovodiRegistrySchema } from "../../src/shared/povodi.ts";
import { StationsFileSchema } from "../../src/shared/registry.ts";
import { NO_RIVER_NAME, RiverRegistrySchema } from "../../src/shared/rivers.ts";

const OUT = "public/map";

const registry = StationsFileSchema.parse(
  JSON.parse(await readFile("registry/stations.json", "utf8")),
);
const gauges = [
  ...RiverRegistrySchema.parse(JSON.parse(await readFile("registry/rivers.json", "utf8"))).gauges,
  ...PovodiRegistrySchema.parse(JSON.parse(await readFile("registry/povodi-gauges.json", "utf8")))
    .gauges,
];
const frame = mapFrame(DESKTOP_MAP_WIDTH);

const feederNames = [...new Set(registry.stations.map((s) => riverName(s.river)))].sort();
// The gauges' rivers the reservoirs' query did not ask for. One more cached request; a changed
// list of names is a new request.
const gaugeNames = [
  ...new Set(
    gauges.filter((g) => g.river !== NO_RIVER_NAME).flatMap((g) => gaugeRiverNames(g.river)),
  ),
]
  .filter((name) => !feederNames.includes(name))
  .sort();
const [countries, places, rivers, namedWaterways] = await Promise.all([
  naturalEarth("ne_10m_admin_0_countries"),
  naturalEarth("ne_10m_populated_places_simple"),
  osmRivers(),
  osmWaterwaysNamed(feederNames),
]);
// After the others: the public Overpass server answers one large query at a time.
const gaugeWaterways = await osmWaterwaysNamed(gaugeNames);

const { geometry, report, detail, gaugesNotFound } = await buildGeometry({
  frame,
  countries,
  places,
  rivers,
  namedWaterways,
  stations: registry.stations,
  gaugeWaterways,
  gauges,
});

await mkdir(OUT, { recursive: true });
const geometryJson = JSON.stringify(geometry);
await writeFile(`${OUT}/geometry.json`, geometryJson);
const detailJson = JSON.stringify(detail);
await writeFile(`${OUT}/rivers-detail.json`, detailJson);

const dem = await demMosaic();
const sizes: string[] = [];
for (const [prefix, palette] of [
  ["hillshade", PALETTES.dark],
  ["hillshade-light", PALETTES.light],
] as const) {
  for (const width of [880, 1760]) {
    const name = `${prefix}-${width}.webp`;
    const webp = await renderHillshade(
      dem,
      mapFrame(width),
      geometry.border,
      geometry.height,
      palette,
    );
    await writeFile(`${OUT}/${name}`, webp);
    sizes.push(`${name} ${Math.round(webp.length / 1024)} KB`);
  }
}

const kb = (n: number) => `${Math.round(n / 1024)} KB`;
console.log(
  [
    `geometry.json ${kb(geometryJson.length)} (${kb(gzipSync(geometryJson).length)} gzipped)`,
    `rivers-detail.json ${kb(detailJson.length)} (${kb(gzipSync(detailJson).length)} gzipped)`,
    ...sizes,
    `rivers: ${report.main.length} main, ${report.tributaries.length} tributaries, ${report.feeders.length} feeders, ${report.connectors.length} connectors`,
    `main: ${report.main.join(", ")}`,
    report.feedersNotFound.length
      ? `feeder streams not found near their reservoir: ${report.feedersNotFound.join(", ")}`
      : "every placed reservoir's stream found",
    gaugesNotFound.length
      ? `${gaugesNotFound.length} gauges whose river is not in the data: ${gaugesNotFound.join(", ")}`
      : "every gauge's river found",
  ].join("\n"),
);
