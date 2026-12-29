# Proposal: a zoomable map of river flows

Status: the owner chose on 2026-12-29 to go ahead with two decisions, data once a day and paddling rivers first. This revision works them in; specs and tasks are in this folder. No product code is written until the owner has confirmed this revision.

## Why

The site shows how full the reservoirs are. The owner wants a second map with the state of the rivers, mainly for paddlers who are deciding where to go. There are too many gauges for one fixed map, so an area must be zoomable to show more detail.

ČHMÚ publishes the current level and flow of 547 gauges as open data under CC BY 4.0, renewed hourly. No open data set of paddling limits was found (searched 2026-12-26: data.europa.eu including the Czech catalogue's records, OpenStreetMap tags, GitHub, ČHMÚ; data.gov.cz itself did not answer). Raft.cz has limits, all rights reserved. The owner therefore decided on 2026-12-26: open data only, "málo, běžně nebo hodně vody", no paddling limits.

On 2026-12-29 the owner decided that collecting once a day is enough for now. The map therefore shows the state at the last daily measurement, says so, and links each gauge to ČHMÚ's current value.

## What Changes

- A switch "Nádrže | Řeky" in the header. Reservoirs stay on the home page; the river map gets its own address, `/reky/`.
- A river map with one mark per gauge, coloured by how today's flow compares with the usual flow at that gauge: "Málo vody", "Běžně vody", "Hodně vody". Gauges without a published usual flow show "Bez srovnání", old readings "Bez aktuálních dat".
- A ring on gauges at a flood stage, named as ČHMÚ's ("1. povodňový stupeň podle ČHMÚ").
- Zoom up to 8× by wheel, pinch, buttons and a river-basin menu. Zooming in reveals more gauges, smaller rivers and the gauges' names. When not all gauges fit, those on paddling rivers show first (a hand-kept list of 52 rivers).
- A list with search by river or gauge name and a filter by state; a card per gauge with flow, level, the change over 3 hours, the usual range, the time of measurement and a link to ČHMÚ.
- A visible note: "Mapa ukazuje množství vody proti běžnému stavu. Neříká, jestli je řeka sjízdná."
- A second note: "Stav se načítá jednou denně. Řeky se mění rychle, aktuální hodnotu najdete u ČHMÚ."
- River data collected once a day, the way the reservoirs are: every morning by the scheduled task on the owner's computer. GitHub's scheduled collection is switched off, for the reservoirs too (the owner's decision of 2026-12-29).

Out of scope: hourly or live values, paddling limits or any claim that a river is runnable, river guides (kilometres, weirs, campsites), forecasts, alerts, history charts, a page per gauge for search engines, street-level zoom.

## Capabilities

### New Capabilities

- `river-map`: the river map, its zoom, list and gauge card.
- `river-status`: the rules for the states and the flood-stage mark.
- `river-data-collection`: daily collection from ČHMÚ's open data.

### Modified Capabilities

- `search-visibility`: `/reky/` joins the sitemap (one more address than "1 + 1 + the number of shown stations"), `llms.txt` and the pages readable without JavaScript.
- `visit-statistics`: a load of `/reky/` counts as one visit; selecting gauges counts nothing.
- `data-transparency`: ČHMÚ is credited, with its licence, on the river map and the methodology page.

## Impact

- New data file `/data/rivers.json`; `latest.json` and the reservoir pages keep their format.
- `pnpm scrape:local` also reads about 550 small files from ČHMÚ's open-data server, one at a time and half a second apart (about 6 minutes), and stores `rivers/latest.json` on the `data` branch. `scrape.yml` loses its schedule and stays for a run by hand.
- Two new files in `registry/`: the gauges with their usual flows, and the list of paddling rivers.
- New map asset with finer rivers, loaded only on zoom.
- One new front-end dependency for zooming (`d3-zoom`).
- No new account, token or secret. The scheduled task "stavvody.cz: daily local scrape" needs new instructions: its command will take about 7 minutes instead of one and start two deploys.
