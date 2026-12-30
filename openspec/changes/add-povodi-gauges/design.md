# Design: Povodí gauges on the river map

## Findings, 2026-12-30

| What | Finding |
|---|---|
| Pages | Each Povodí runs the same software as for reservoirs. `Prehled.aspx` under `SaP` lists all its gauges on one page: level, flow, time, mean flow `Qa`, drought limit `Q355` (the flow exceeded on 355 days a year), a note |
| Gauges | Labe 124, Vltava 304, Morava 111, Odra 56 on the overview (61 in the menu), Ohře 49 |
| Loading page | Povodí Ohře first answered "Prosím, čekejte, načítám data", then with the table. The reservoirs' collection already handles this |
| Time | The overview gives the hour without a date. All 764 dated values on the portals' maps were from the same day; a gauge without a value today has a dash |
| Positions | The Ministry of Agriculture's public layer of hydrological stations gives exact places for most of Labe, Vltava, Odra and Ohře, few for Morava. The portals' own maps give the rest to about 1 km (median 0,7–1,2 km, worst 3,2 km, measured on gauges whose place is known) |
| Same gauge, both sources | 351 pairs with a flow in both: 268 within 10 %, 326 within 25 %. The two were read at different times |
| Mean flow, both sources | The same for most pairs (341 pairs, middle 80 % between 1,00 and 1,08 times ČHMÚ's) |
| Hydropower plants | No public live data of ČEZ or other operators found. Orlík, Slapy, Štěchovice and Kamýk all read 0 m³/s in the morning, as the plants run only part of the day |

Counts in this change were made by matching names and places with a script. Building the registry checks every pair by hand, so they can move by a few.

## Decisions

### 1. Where the two sources meet

| Approach | Gains | Costs |
|---|---|---|
| **A. ČHMÚ first, Povodí where ČHMÚ has nothing (chosen)** | Today's gauges keep their values, addresses and open licence; one mark per place | A registry of pairs has to be built and checked once |
| B. Two layers with a switch | No pairing | Two marks on one spot for some 480 gauges; the visitor has to understand the difference |
| C. Povodí instead of ČHMÚ | One kind of page, five requests | Loses the 3-hour change, the full usual flows, and the open licence |

A flow is taken from the Povodí only when ČHMÚ gives none for that gauge. The flow and its time then come from the Povodí and the card says so. The level stays ČHMÚ's, so its flood stage is still judged by its own numbers.

### 2. Estimated comparison

ČHMÚ gives 13 points of usual flow per gauge, the Povodí two: `Qa` and `Q355`. The limits of the usual flow are estimated from them:

- low below 0,201 × Qa + 1,02 × Q355
- high above 1,085 × Qa + 0,172 × Q355

Tested on the 458 gauges where ČHMÚ gives the full curve, fitted on one half and checked on the other: the estimate gives the same state on 93 % of the days of an average year (half of the gauges differ on 20 days or fewer, one in ten on 56 or more). With the Povodí's own numbers it is 92 %. With the mean flow alone it would be 87 %, so a gauge without `Q355` gets no comparison.

The card says "Srovnání je odhad z průměrného průtoku a hranice sucha." and gives the two limits with "asi". It does not say on how many days a year there is that much water, because two points are not enough for that. Marks on the map look the same as others: the state means the same thing. ČHMÚ's curve, where it exists, always wins.

### 3. Which gauges are added

Added: gauges with a flow and a verified place. Left out:

| Left out | Why |
|---|---|
| Outflows of Orlík, Kamýk, Slapy, Štěchovice, Hněvkovice, Kořensko | The plants release water for part of the day. One reading would say "0" or "high" by chance. Vrané, which evens the flow out, stays |
| Inflows to reservoirs with a gauge right below | Two marks on one spot |
| Mill races and artificial channels | Not a river |
| Austrian gauges | Given to Povodí Vltavy as a courtesy by the Austrian office |
| Gauges without a flow, or with no verifiable place | Nothing to show, or nowhere to show it. Two exceptions at the owner's request, both with a place from the ministry's layer: Labe – Hradec Králové gives only a level, Orlice – Hradec Králové was out of order when the registry was made |

Outflows of other dams stay, about 25, with names in plain words ("pod VD Vír").

### 4. Collection

- `registry/povodi-gauges.json`, built once and checked by hand: portal, station number, and either the ČHMÚ gauge it belongs to or a new gauge's name, place, area, address and flood limits (read once from its detail page).
- A pair is accepted when river and place agree and the two mean flows differ by less than 30 %. The first automatic pairing joined Opatovice with Ústí nad Labem; the mean flow gives this away.
- Daily: `pnpm scrape:local` publishes the reservoirs, then ČHMÚ's rivers, then reads five overview pages into a file of its own, `rivers/povodi.json`. Two seconds between requests to one host, the project's User-Agent, robots.txt obeyed, as for reservoirs.
- An own file keeps the two collections apart: a failed Povodí leaves its last values with their times, and they turn grey after 36 hours. The other four and ČHMÚ are untouched.
- The hour belongs to the date the page shows; an hour later than the page's clock belongs to the day before.
- Columns are found by heading, never by position. A table without the expected headings counts as a failure.

### 5. On the page

- A new gauge competes for space like any other: paddling rivers first, then by mean flow. The whole-country view stays as dense as today, more shows on zooming in.
- Card: "Zdroj: Povodí Vltavy, data bez záruky, neověřená", link "Aktuální stav na webu Povodí Vltavy". No line about the change in 3 hours, because the overview gives only the newest value.
- Flood stage of a new gauge: by the Povodí's limits, worded "podle Povodí Vltavy".
- Under the map: ČHMÚ with its licence as today, and "u části stanic státní podniky Povodí, bez záruky".
- The headline counts all compared gauges, so its total grows from about 450 to about 600.

## Risks

- [The Povodí have not agreed to the use of river pages] → Same terms as for the reservoirs; Povodí Ohře allowed reading for the reservoirs. Any Povodí can be switched off by one line and its gauges disappear.
- [The estimate is wrong near the limits] → Said on the card and in the methodology.
- [A portal changes its page] → Collection of that portal fails loudly, the rest goes on.
- [A place from the portal's map is off by a kilometre] → Checked against the river's line and the named village; unclear ones are left out.
- [The morning run takes longer] → Five requests to five hosts, well under a minute. It runs last.
