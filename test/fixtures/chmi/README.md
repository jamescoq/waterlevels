# ČHMÚ open-data fixtures

Saved copies of files from https://opendata.chmi.cz/hydrology/, used by the river parser tests (add-river-map change). Captured on 2026-12-29 about 11:20 Prague time.

| File | Source | Content |
|---|---|---|
| `meta1.json` | `now/metadata/meta1.json` | the gauge list, cut to the 12 gauges below |
| `meta3.json` | `now/metadata/meta3.json` | the same gauges with hydrological order, mean flow and ČHMÚ page |
| `now/{objID}.json` | `now/data/{objID}.json` | the day's 10-minute values of each gauge |
| `mdq/CHAR_MDQ_{objID}.json` | `characteristic/data/hydrological_characteristic/` | flow-duration curve, for the first three gauges |

Gauges: Labe – Špindlerův Mlýn (001000), Sázava – Kácov (165000), Vltava – Vyšší Brod (109000), Vltava – Praha - Chuchle (200100), Šumperk náhon without a river name (351000), Lužická Nisa – Proseč nad Nisou (314000), Bělá – Jeseník (311000), Labe – Děčín (240000), Moravská Sázava – Lupěné (354000), Pilníkovský potok – Chotěvice with flood stages by flow (004300), Malše – Leopoldschlag across the border (111550), Stropnice – Humenice with a level only (113400).

The data are ČHMÚ's open data under CC BY 4.0 and are kept here unchanged apart from the cut, only for testing.

Replace a fixture only when ČHMÚ changes a format, and keep the parser tests passing against the new copy.
