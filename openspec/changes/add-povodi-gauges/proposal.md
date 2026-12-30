# Proposal: Povodí gauges on the river map

Status: waiting for the owner's approval. The owner chose the scope on 2026-12-30 ("Doplnit i přidat").

## Why

The river map shows ČHMÚ's 548 gauges. On 34 of them the flow is missing, and 64 more have a flow but nothing to compare it with. The five Povodí publish flows of about 650 gauges on their own pages "Stavy a průtoky". Most are the same gauges, but about 140 are not on the map, some on rivers people ask about: Otava – Topělec, Sázava – Český Šternberk, Labe – Brandýs nad Labem, Divoká Orlice – Litice, Kamenice – Plavy.

## What Changes

- About 140 gauges of the Povodí are added, about 110 of them with a comparison.
- A gauge of ČHMÚ without a flow gets the Povodí's flow (19 of 34 on 2026-12-30). ČHMÚ's own value always wins.
- A gauge without ČHMÚ's usual flows is compared by an estimate from the Povodí's mean flow and drought limit (about 45 gauges). The card says that it is an estimate.
- Every card names the source of its flow and links to that source's page.
- One request a day to each Povodí's overview page, after the reservoirs and ČHMÚ.

Out of scope: data from the operators of hydropower plants (no public live source was found), hourly collection, a history of flows, paddling limits.

## A change of an earlier decision

On 2026-12-26 the owner chose open data only for the rivers. The Povodí publish these pages without an open licence, only with "Veškerá uváděná data jsou bez záruky". This change therefore puts the rivers on the same footing as the reservoirs: public pages, read once a day, source named, no licence claimed. A source can be switched off by one line.

## Capabilities

### Modified Capabilities

- `river-data-collection`: a second, independent collection from the five Povodí and a registry of their gauges.
- `river-status`: the estimated comparison.
- `river-map`: which Povodí gauges are shown.
- `data-transparency`: source per card, credits, methodology.

## Impact

New `registry/povodi-gauges.json`, `rivers/povodi.json` on the `data` branch, a parser for the overview page, `src/derive/rivers.ts`, the gauge card, the credits and the methodology, the page's description for search engines, `llms.txt`, and the switch at the top, which no longer gives numbers: the river headline counts only compared gauges, so the two totals looked like a contradiction. Addresses of today's gauges do not change.
