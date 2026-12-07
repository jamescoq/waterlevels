# Proposal: stop rating storage zones of zero height

Status: proposed, awaiting the owner's review.

## Why

Two dams have a storage level equal to their permanent pool in the registry: VD Nové Mlýny - Střední nádrž (both 170.00 m) and VD Stráž pod Ralskem (both 306.83 m). Their storage zone has no height, so the portal can only report its fill as 0 % or 100 %. Between 23 November and 6 December 2026, Povodí Moravy reported Střední nádrž at 0 % at 169.97–170.00 m and at 100 % at 170.02–170.14 m, while the total volume barely moved (17.25–18.98 mil. m³). The site showed "0 % zásobního prostoru" and "Nízká zásoba" on the map, the card, the headline counts and the FAQ ("Nejméně naplněné zásobní prostory mají VD Nové Mlýny - Střední nádrž (0 %)"). Readers take that to mean the reservoir is empty. On the other days the same 2 cm rise also counted as retention in use, so the station turned "Nad zásobní hladinou" at 100 %.

## What Changes

- A station whose storage level is not above its permanent pool gets the status "Jen hladina", whatever fill, level or retention the portal reports. This rule comes right after "Plánované snížení", before "Nad zásobní hladinou".
- Its fill percentage and filled storage volume are not passed to the page, so the map, card, headline, FAQ and station-page description show none.
- Its card note reads "Zásobní hladina je u této nádrže stejná jako hladina stálého nadržení. Povodí proto uvádí naplnění jen jako 0, nebo 100 %, a my ho neukazujeme."
- The texts that explained "Jen hladina" as "Povodí neuvádí naplnění" (methodology page, FAQ, `llms.txt`) also cover this case.

Out of scope: a fill computed from total volume, and any change to the registry or the scraper.

## Capabilities

### Modified Capabilities

- `station-status`: status precedence and the "Jen hladina" rule gain the zero-height storage zone.
- `station-detail`: the note for stations outside the rating gains the zero-height case.

## Impact

- `src/shared/status.ts`: `StatusInput.permanentLevel`, `hasZeroHeightZone()`, level-only reason `zero-height-zone`.
- `src/derive/latest.ts`, `src/shared/latest.ts`: the new reason in `latest.json`; zone figures left out for these stations.
- Today's counts: one station moves from "Nízká zásoba" or "Nad zásobní hladinou" to "Jen hladina" (Stráž pod Ralskem is "Bez dat" while Povodí Ohře is paused).
