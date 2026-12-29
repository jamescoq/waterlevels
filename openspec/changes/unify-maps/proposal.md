# Proposal: one layout for the reservoir map and the river map

Status: approved by the owner on 2026-12-29 ("Podle návrhu", with mock-ups of both pages and the phone).

## Why

The two maps were built months apart and behave differently. The headlines have different sizes; the reservoirs' counts stand above the map and the rivers' in the legend under it; only the rivers can be zoomed and moved to a basin; a reservoir's card is a tab beside the list, a gauge's card takes the list's place. A visitor who knows one map has to learn the other. The scale "málo / běžně / hodně vody" also reads clumsily.

## What Changes

- Both pages: eyebrow, headline of one size with the numbers in the accent colour, one paragraph, the counts as buttons that filter the map and the list, the map with its controls, a legend that only explains, and a panel with search, "Jen … ve výřezu mapy", a count and the list. A card takes the list's place and closes with "← Zpět na seznam". On a phone it is a sheet over the lower half.
- The reservoir map zooms and pans as the river map does and gets the basin menu. The tabs and the hint are gone.
- Choosing a basin also narrows the list, on both pages.
- River states are "Vysoký průtok", "Běžný průtok" and "Nízký průtok"; the headline is "Na {n} z {total} stanic je vysoký průtok", or names the usual or low flow when that is the most common state, as before.

Out of scope: pages of single rivers, new colours, any change of the data collected or of the thresholds.

## Capabilities

### New Capabilities

- `map-controls`: what the two maps have in common: counts as filter, zoom, basin menu, list tools, card in place of the list.

### Modified Capabilities

- `river-map`, `river-status`, `data-transparency`: the new names, headline and one paragraph; the legend without counts.
- `station-map`, `station-list`, `station-detail`, `national-summary`: zoom, basins, search, the card without tabs, counts as filter.

## Impact

Browser code (`src/web`), one new field in `latest.json` (`place`, a station's true place on the map), texts of the methodology and of `llms.txt`. Addresses, collection and registry are unchanged.
