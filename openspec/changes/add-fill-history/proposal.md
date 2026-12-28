# Proposal: fill history on the station card

Status: approved by the owner on 2026-12-28.

## Why

The card says how full a reservoir is today and how its level changed since yesterday. It does not show whether the reservoir has been filling or emptying. The owner asked for the history of the fill on every reservoir's card, from the data the site has already scraped.

## What Changes

- The card gets a line chart "Vývoj naplnění" under the change since yesterday: one value per day, all collected days, on a fixed 0–100 % axis.
- Days without a measurement are bridged with a dashed line. Nothing is computed for them.
- Pointing, tapping or the arrow keys show a day's date and exact value. A line under the chart sums up the last 30 days, for example "Za 30 dní: +5 procentních bodů".
- The build writes one small history file per station from the `data` branch. The browser loads it when a card opens.
- The methodology page says where the history comes from and when it starts.

Out of scope: history of the level, inflow or outflow; a period switch; comparison with earlier years or a usual range; the national total over time; history fetched from the portals; correcting published values.

## Capabilities

### Modified Capabilities

- `station-detail`: new requirement "Fill history".
- `data-transparency`: the methodology page explains the history.

## Impact

- New files `/data/history/{station id}.json`, about 1 KB each today. `latest.json` keeps its format.
- `pnpm derive` reads all snapshots instead of the last 31.
- No new requests to the Povodí portals and no new dependency.
