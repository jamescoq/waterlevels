# Map assets

Builds the map's static layers in the same projection and frame as the station circles (`src/shared/projection.ts`; design.md Decision 5).

```bash
pnpm map:build     # writes public/map/geometry.json, rivers-detail.json, hillshade-880.webp, hillshade-1760.webp and hillshade-light-*.webp for the light mode
pnpm map:basins    # writes public/map/basins.json, from the committed geometry.json
pnpm map:preview   # writes .cache/map-preview.png: everything composed, for a visual check
```

Run by hand on a developer machine; the outputs are committed. Downloads are cached in `.cache/map-sources/`, so a rerun sends no requests and reproduces the committed files. Delete that folder to fetch fresh data.

## Sources, licences and credits

| Layer                     | Source                                                                                                                                                                         | Licence                                                   | Credit required                                                                                                                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Country border, city dots | [Natural Earth](https://www.naturalearthdata.com/) 1:10m, release v5.1.2 (`ne_10m_admin_0_countries`, `ne_10m_populated_places_simple`)                                        | Public domain                                             | No (“Made with Natural Earth” appreciated)                                                                                                                                                                     |
| Rivers and streams        | [OpenStreetMap](https://www.openstreetmap.org/) via the Overpass API (`waterway=river` in Czechia, plus streams named in the station registry and in the river-gauge registry) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/)    | Yes: “© přispěvatelé OpenStreetMap” with a link to https://www.openstreetmap.org/copyright                                                                                                                     |
| Basin outlines            | [ČHMÚ](https://open-data-chmi.hub.arcgis.com/), „Rozvodnice povodí 3. řádu“ (watersheds of the 3rd order)                                                                      | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Yes: © Český hydrometeorologický ústav, with the licence and that the data were changed                                                                                                                        |
| Relief (hillshade)        | [Copernicus DEM GLO-90](https://spacedata.copernicus.eu/collections/copernicus-digital-elevation-model), read from the public AWS bucket `copernicus-dem-90m`                  | Copernicus DEM licence (GLO-90 free for everyone)         | Yes, for adapted data: “produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved” |

The Copernicus wording was checked against the Copernicus Data Space page for COP-DEM (User Obligations) on 2026-11-24. The full notices are on the methodology page (`/metodika/#licence`); a short credit line sits under the map, because OpenStreetMap and Copernicus ask for the credit where the map is seen.

## How the layers are made

- **Border:** Czechia's polygon from Natural Earth, projected and simplified to 0.35 px.
- **Rivers:** OpenStreetMap ways grouped into rivers (same name, connected). Main rivers are 150 km or longer, tributaries 40–150 km, feeder streams are the stream at each placed reservoir. Every chosen river is followed downstream to the river it flows into, which is kept too, so every tributary meets its main river. Clipped to the border and simplified to 0.35 px.
- **River detail (`rivers-detail.json`):** what the river map (`/reky/`) loads once it is zoomed to 2×. The same rivers in the same three weights, simplified to 0.1 px instead of 0.35 px (0.8 px on screen at the largest zoom, 8×), each river an entry with its OpenStreetMap name, its stretches joined so that the map can write the name along it, plus a fourth weight: the smaller rivers and streams that have a gauge in `registry/rivers.json` and are not drawn yet. Each is the waterway of the gauge's river name that passes within 3 km of the gauge, followed downstream to a drawn river. ČHMÚ's second names in brackets ("Olešnice (Kokorka)") are tried both ways. The build lists the gauges whose river it did not find; their marks are drawn without a line.
- **Basins (`basins.json`):** the five areas of the river map's basin menu, loaded when a visitor chooses one. ČHMÚ's 122 watersheds of the 3rd order, each given its area by the rule for gauges (`areaOf` in `src/rivers/registry.ts`), joined, simplified to 0.15 px and clipped to the border of `geometry.json`. Holes (opencast mines) are filled and pieces under 5 px² dropped. Run it again after `geometry.json` changes.
- **Cities:** the twelve Czech cities in Natural Earth, with Czech names.
- **Hillshade:** elevation sampled at every pixel of the projected frame, shaded with Horn's method (sun from the north-west at 45°, relief exaggerated 2×, muted in lowlands), tinted in the design's blues and made transparent outside the border. Two widths: 880 px and 1760 px for high-DPI screens.

## Budgets (design.md, Performance budget)

| File                 | Budget               |
| -------------------- | -------------------- |
| `geometry.json`      | under 150 KB gzipped |
| `rivers-detail.json` | under 200 KB gzipped |
| `basins.json`        | under 60 KB gzipped  |
| each hillshade       | under 300 KB         |

`test/map-assets.test.ts` checks these, and that the committed files match the projection's frame.
