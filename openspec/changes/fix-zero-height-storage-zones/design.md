# Design: stop rating storage zones of zero height

## Context

`deriveStatus` rates a station from the portal's storage-zone fill. The storage zone lies between the permanent pool (`levels.permanent`, "Hladina stálého nadržení") and the storage level (`levels.storage`, "Hladina zásobního objemu"). When the two are equal, the zone is a plane: the portal reports it as 100 % filled as soon as the level is above it and 0 % otherwise, and anything above it counts as controllable retention.

## Decisions

### 1. Detect the case from the registry's levels, not a flag

`hasZeroHeightZone(storage, permanent)` is true when both levels are known and the storage level is not above the permanent pool. Both affected stations are caught today, and a portal that later publishes such levels for another dam is caught without editing the registry. A registry flag would have to be kept in step by hand, and `registry:build` rewrites the file from the portals.

### 2. The rule runs before "Nad zásobní hladinou"

For Střední nádrž a level of 170.02 m is 2 cm above the storage level and fills 0.2 mil. m³ of retention, so the existing rule 3 would turn it purple at 100 % on those days. That would replace a 0/100 % flip with a "Jen hladina"/"Nad zásobní hladinou" flip. The zero-height rule therefore runs after "Bez dat" and "Plánované snížení" and before "Nad zásobní hladinou". The cost: a real flood at such a dam shows "Jen hladina", not purple. The card still shows the level and the cut-through, and "Živá data na webu Povodí" links to the portal.

### 3. Leave the zone's figures out of latest.json

`buildLatest` sets `fillPct`, `fillPctRaw`, `storageFilled` and `storageCapacity` to null for these stations. `shownFill` already hides the percentage for "Jen hladina", but the card's "Zásoba vody" row and the station-page description read the zone figures directly and would still say "0 z 17,6 mil. m³" or "17,6 z 17,6". Nulling them in one place keeps every consumer consistent.

### 4. Its own level-only reason

`levelOnlyReason: "zero-height-zone"` lets the card say why, instead of the "Povodí naplnění neuvádí" note, which would be untrue: Povodí does publish a fill, it just carries no information.

## Risks

- If an owner ever lowers the permanent pool below the storage level, the station returns to the normal rating on the next registry build. That is the intended behaviour.
