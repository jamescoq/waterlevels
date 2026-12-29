# Design: river map

## Context

The site is static, on GitHub Pages, and prerendered on each deploy. The map is SVG over a relief image, projected at build time, without a map library. The registry and types already speak of stations, and v2 was planned to add river gauges.

The owner decided on 2026-12-29: data are collected once a day, and paddling rivers come first on the map.

How the reservoirs are collected today (checked on 2026-12-29 against the `data` branch and the run lists): the collection that counts is a scheduled task on the owner's computer, which runs `pnpm scrape:local` every day at 09:30 and publishes all five Povodí within two minutes. GitHub's own schedule still ran every afternoon as the backup, without Povodí Moravy and Ohře, until the owner had it switched off that day. Since 17 December the morning run was missing on 3 days of 13, when the computer was off.

ČHMÚ open data, checked on 2026-12-26 and reviewed on 2026-12-29:

| What | Where | Finding |
|---|---|---|
| Gauges | `/hydrology/now/metadata/meta1.json`, `meta3.json` | 547 gauges (548 three days later) with coordinates, river, flood stages and a ČHMÚ page address |
| Current values | `/hydrology/now/data/{objID}.json` | One file per gauge, 10-minute values since midnight UTC. 514 gauges have a flow, 33 only a level |
| Usual flow | `/hydrology/characteristic/data/hydrological_characteristic/CHAR_MDQ_{objID}.json` | Flow exceeded on 30 to 364 days a year, and the mean yearly flow (`Qa`), 1991–2020 |
| robots.txt | `https://opendata.chmi.cz/robots.txt` | 404 on 2026-12-26, which the project's rule reads as "no rules" (`src/scraper/robots.ts`) |
| Both flow and usual flow | – | 450 gauges |
| Cross-origin access | response headers | None, so a visitor's browser cannot read the files directly |
| Size | `/hydrology/now/data/` | 548 files, about 4 MB at 10:00 and growing through the day. No file holds all gauges at once |
| Licence | ČHMÚ's own answer "Jak mohu používat otevřená data ČHMÚ?" on chmi.cz | CC BY 4.0: free use with the source credited. No service level is promised |
| Daily reset | `/hydrology/now/data/` | The files start again at 00:00 UTC; the day before moves to `/hydrology/recent/` |

## Goals / Non-Goals

**Goals:** a paddler sees within seconds where there was more water than usual at the last daily measurement; dense areas are readable on a phone; everything comes from open data; hosting stays free and serverless.

**Non-Goals:** saying whether a river can be paddled. A brook can carry "hodně vody" and still be too small. Showing the flow of this hour: the values are collected once a day, and the card links to ČHMÚ for the current one.

**Anti-goal:** a green mark that a visitor reads as "safe" or "runnable". Colours and wording avoid it (Decision 2).

## Decisions

### 1. State from the flow-duration curve

Let Q90 and Q270 be the flows exceeded on 90 and 270 days in an average year.

| State | Rule | Meaning |
|---|---|---|
| Málo vody | flow < Q270 | the driest quarter of the year |
| Běžně vody | Q270 ≤ flow ≤ Q90 | the middle half |
| Hodně vody | flow > Q90 | the wettest quarter |
| Bez srovnání | level only, or no Q90 and Q270 published | 97 gauges today; values are shown without a rating |
| Bez aktuálních dat | newest value older than 36 hours | the reservoirs' rule (`STALE_AFTER_HOURS`), evaluated in the browser |

On 2026-12-26 this gave 80 low, 159 usual and 211 high, for example Otava high, Sázava usual and Vltava in Prague low.

The comparison is with the whole year, not the season. "Usual for August" would call a nearly dry river normal, which is no use to a paddler.

Flood stages 1–3 are ČHMÚ's own thresholds, compared by level or flow as ČHMÚ's `SPA_TYP` says. The mark is a ring on top of the state and names ČHMÚ; the card adds the time, "1. povodňový stupeň podle ČHMÚ v čase měření". The site sends no alerts and adds no danger wording of its own: the value can be a day old, and ČHMÚ's older terms reportedly forbade using the data for warnings (see Risks).

A value with ČHMÚ's `affected` flag gets the note "Měření může být ovlivněné (led, práce v korytě)".

The card gives the change of the flow and of the level over the 3 hours before the newest value, read from the same file: "↗ +4 cm". The files start again at 00:00 UTC, so a run in the first 3 hours after that (01:00–04:00 Czech winter time) gives "neznámá". The scheduled run is later in the day.

The card also says on how many days a year the gauge carries at least today's flow ("Aspoň tolik vody tu teče asi 233 dní v roce"), read off the whole flow-duration curve, so `rivers.json` carries all 13 points of it, not only Q90 and Q270.

### 2. Look

Same dark style as the reservoir map. Every gauge is a circle of one size, filled like a glass: Málo vody amber and nearly empty, Běžně light blue and half full, Hodně strong blue and full. Bez srovnání is grey with a waterline and Bez aktuálních dat grey and dashed, both as on the reservoir map. This is how the prototype at https://claude.ai/artifact/QgpmXPaX7WBHXZaxiYBxXc looks. States differ by shape as well as colour. No green and no red. Mark size is the same for all gauges, so size is not mistaken for amount of water. A paddling river's gauge looks like any other: the list of paddling rivers only decides the order (Decision 3).

### 3. Zoom: own SVG map, extended

| Approach | Gains | Costs |
|---|---|---|
| **A. Extend the current SVG map (chosen)** | Same look, no outside service, visitors' addresses go nowhere, small download | Finer rivers must be prepared; detail ends at region level |
| B. MapLibre with vector tiles | Smooth zoom to any detail, roads and towns | A large library, a tile source to host or depend on, a new visual style |
| C. Fixed regional maps to click into | Simplest | No free zoom; rivers are cut at region edges |

The owner spoke of the result, not the technique, so A is the author's pick. It matches the earlier decision against a map library for a map that ends at region level.

- Zoom 1× to 8×. At 8× the view is about 60 km wide on both phone and desktop. Panning stops at the border.
- Inputs: wheel, pinch, double click, + and − buttons, "Celá ČR", and a basin menu (Moravy, Odry, Ohře, Vltavy, Labe). Keyboard: the buttons, the menu and the marks in view are reachable; every gauge, shown or not, is reachable through the list.
- On phones one finger scrolls the page while the map is at 1×; two fingers zoom. Once zoomed in, one finger pans.
- `d3-zoom` handles the gestures; Preact draws. With `prefers-reduced-motion` the zoom jumps instead of animating.
- **Which gauges show:** the browser computes for each gauge, when the page loads, the map is resized or a filter is set, the lowest zoom at which it fits without touching a more important one. Marks never overlap and never flicker while panning.
- **Order of importance** (the owner's choice): gauges on paddling rivers first, then the rest. Among the paddling rivers, one gauge of each river comes before a second gauge of any, so the whole-country view shows many rivers and not ten gauges of the Labe. Within each step the larger mean yearly flow wins (`Qa` from the usual-flow file; gauges without one go last).
- The paddling rivers are a hand-kept list, `registry/paddling-rivers.json` (Appendix). An entry is a river's name as ČHMÚ writes it. Names repeat (ČHMÚ has four rivers called Bělá, three Kamenice, two Blanice), so an entry may name its gauges. An entry may also name the gauge shown first; otherwise it is the one with the largest mean flow. The list holds no limits and is never shown as a claim that a river can be paddled.
- Measured with the earlier order, by flow alone; the counts depend on the map's size, not on the order, to within a few marks:

| Zoom | Phone | Desktop |
|---|---|---|
| 1× | 26 | 128 |
| 2× | 96 | 283 |
| 4× | 250 | 439 |
| 8× | 414 | 506 |

- Gauges still hidden at 8× are in the list. Selecting any gauge moves the map to it and shows it at every zoom. The map says how many are shown: "Zobrazeno 26 z 547 stanic ve výřezu, přibližte pro další".
- With a filter on, only the matching gauges compete for space, so more of them show.
- The basin menu and the list use five areas named after the Povodí enterprises. A gauge's area comes from ČHMÚ's hydrological order number: 1-01 to 1-05 Labe, 1-06 to 1-12 Vltavy, 1-13 to 1-15 Ohře, 2-01 to 2-03 Odry, 2-04 Labe west of 16° E and Odry east of it, 4-02 Vltavy, the rest of 4 Moravy; every gauge on the Labe itself is Labe. It is a navigation aid, not a statement of who manages the river.
- The chosen basin is outlined with `public/map/basins.json` (39 KB gzipped, loaded on the first choice, built by `pnpm map:basins`): ČHMÚ's 3rd-order watersheds joined by the same rule, so gauges and outline agree. The exceptions are gauges abroad or on the border line, and the lower Labe: its gauges belong to Labe while it runs through the watersheds of the areas Vltavy and Ohře. Opencast mines without an outflow, holes in the source, are filled.
- `d3-zoom` hands the wheel to the page at either end of the zoom. The map keeps it instead until the pointer leaves, so the page does not jump; a visitor who only scrolls down past the map at 1× is not held.
- On phones the map is taller than the country's shape, and the card opens as a sheet over the lower half, so the selected gauge stays visible.
- Names on the map are the cities and, next to marks, the river's name in the wide view and the gauge's name from 3× up. The browser places them where they touch no mark and no other name, and leaves out those that do not fit; the counts above are marks only. Rivers get no names along their lines in this change.
- Marks and labels keep their screen size. The current relief and `geometry.json` serve 1×. Above 2× the browser loads `rivers-detail.json` with finer lines and the smaller gauged rivers, and the relief fades so its pixels do not show.
- `rivers-detail.json` is built by the map pipeline (`pnpm map:build`). The cached OpenStreetMap data holds rivers and the reservoirs' streams only, so the pipeline also fetches the gauges' streams by name, once, the way it does for reservoirs. Budget: under 200 KB gzipped. Measured without the added streams: 126 KB with lines simplified to 0.1 px (0.8 px on screen at 8×); the prototype's 254 KB came from simplifying to 0.06 px.

### 4. Addresses and page

- `/reky/` is a prerendered page with its own title, description, canonical address and sitemap entry. Its HTML holds the full gauge list, so it reads without JavaScript, and it embeds `rivers.json` the way the reservoir pages embed `latest.json`, so every deploy brings fresh values without a second request.
- The header on `/reky/` shows the time of the last successful river collection, as the reservoir page shows its own.
- A selected gauge is `/reky/?vodocet={slug}`, the slug built from the river and gauge name (`sazava-kacov`); the build fails if two gauges share one. The parameter cannot be `stanice`: the site turns every `?stanice=` into a reservoir page or drops it (`resolveLocation` in `src/web/data.ts`). Inside the data a gauge is keyed by ČHMÚ's station number, which never changes. No page per gauge in this change: it would add 547 prerendered pages, several times today's number, for a value that is a day old when people search for the current one. It can come later without changing these addresses.
- The header switch is two plain links. `/reky/` is its own Vite entry, like `/metodika/`, so river code and data load only there and the reservoir page gets no heavier.
- Above the map the page has a headline from the data, "Hodně vody teče na 211 z 450 porovnaných stanic" (it names the most common of the three states), and two sentences: what the map compares and that it does not say whether a river can be paddled; and "Stav se načítá jednou denně. Řeky se mění rychle, aktuální hodnotu najdete u ČHMÚ."
- Every card gives the measurement time and the link "Aktuální stav na webu ČHMÚ" to the gauge's own ČHMÚ page.
- The page title and wordmark on `/reky/` say "Stav řek".

### 5. Daily data, collected with the reservoirs

River data take the reservoirs' path: the owner's computer collects in the morning, the `data` branch stores, the deploy builds.

| Step | What | Where |
|---|---|---|
| By hand, about once a year | `pnpm rivers:registry` reads ČHMÚ's two gauge lists (`meta1.json`, `meta3.json`), the usual flows and the paddling list, and writes `registry/rivers.json`: per gauge ČHMÚ's number and file name, names, slug, position, flood stages, flow-duration curve, mean flow, paddling order | committed on `main` |
| Daily | `pnpm rivers --data-dir data` reads robots.txt, the gauge list and one file per registered gauge, and writes `rivers/latest.json`: per gauge the newest flow and level with their time, the 3-hour change and the `affected` flag | `pnpm scrape:local`, right after it has published the reservoirs; it commits to the `data` branch |
| Every deploy | `pnpm derive` joins the registry and `rivers/latest.json` into `public/data/rivers.json` with the state of every gauge | `deploy.yml`, unchanged |

- **Once a day.** A run that finds a collection from the same Prague day makes no request. So a repeated run costs ČHMÚ nothing.
- **Pace.** The existing client, one request at a time, the bot's User-Agent, robots.txt obeyed, but half a second apart instead of the Povodí portals' two: 550 requests in about 6 minutes. At two seconds the run takes 20 minutes, twice the 10 minutes the scheduled task gives its command. The two-second rule was written for web pages that people read; these are small files on a server meant for downloading, and two requests a second at most, once a day, is far less than one visitor's browser asks of a web page.
- **Reservoirs first.** `pnpm scrape:local` publishes the reservoirs and starts their deploy as it does today, in about a minute, and only then collects the rivers, pushes them and starts a second deploy. A slow or failing ČHMÚ can never hold back the reservoirs, and each half runs even when the other failed.
- **One file, overwritten.** `rivers/latest.json` replaces itself every day; the branch's history keeps the older days if a chart is ever wanted.
- **Gaps.** A gauge whose file is missing, empty or unreadable keeps its entry from the previous `rivers/latest.json`, with its old time, so the 36-hour rule greys it by itself. If fewer than 70 % of the registered gauges give a value, or 10 files in a row fail, the run stops, writes nothing and fails.
- **Who learns of a failure.** The command says so and ends with an error, which the scheduled task reports. A river failure never holds back the reservoir data.
- **New gauges.** Gauges in ČHMÚ's list that the registry lacks are named in the job's log and in `rivers/latest.json`, and not published until the registry is rebuilt.
- **Builds without the network.** `pnpm dev:data` writes a river fixture, so CI and local builds never contact ČHMÚ. With no `rivers/latest.json` at all, every gauge is "Bez aktuálních dat" and the build still passes.

Rejected: collecting only on GitHub (the first draft of this decision: rivers would arrive in the afternoon instead of the morning, and would depend on ČHMÚ answering GitHub's runners, which is untested); hourly collection (the owner's decision: once a day is enough for now; it needed an outside scheduler, an access token and about 13 000 requests a day); collecting inside the deploy (every push to `main` would read ČHMÚ again); a Cloudflare Worker as a live proxy (adds a server part); letting browsers read ČHMÚ directly (no cross-origin access).

## Risks / Trade-offs

- [ČHMÚ states CC BY 4.0 for its open data. An older terms document, quoted by another project as forbidding use for warnings and excessive automated download, is no longer at its address, and it is unclear whether it ever covered this feed] → Credit ČHMÚ with the licence on the page and in the methodology. The flood-stage ring only repeats ČHMÚ's own stage and names it; it can be dropped without touching the rest.
- [The owner's computer is off and nothing else collects] → The last values stay with their times; from 36 hours on the rule greys both maps, with the headline "Aktuální data o řekách nejsou k dispozici" on the river page. The morning run was missing on 3 days of 13 in December 2026. The owner accepted this by switching GitHub's collection off; `scrape.yml` can still collect the reservoirs by hand.
- [A value is up to a day and a half old, and rivers change within hours] → The measurement time on every card, the collection time in the header, the sentence above the map, the link to ČHMÚ's current value, and grey after 36 hours.
- [Visitors take "hodně vody" for "runnable"] → The note under the legend and on every card, no green, and a sentence in the methodology.
- [Values are unvalidated] → "Data ČHMÚ bez záruky, neověřená" on the card and the page.
- [97 gauges have no comparison, some on known rivers such as Sázava in Havlíčkův Brod] → Shown with values and labelled honestly; no estimate from neighbours.
- [A few gauges lie just across the border, e.g. Leopoldschlag on the Malše] → Kept, drawn outside the border line; the pan limits include them.
- [Dams change flow quickly below them] → Time of measurement and 3-hour change on every card.
- [The paddling list is the author's proposal from general knowledge, not from a dataset] → The owner edits one small file; the build fails on a name that matches no gauge.

## Owner's decisions

| Date | Decision |
|---|---|
| 2026-12-26 | Open data only: low, usual or high water. No paddling limits, and no periodic review of limits |
| 2026-12-26 | A clickable preview first; it is the prototype linked in Decision 2 |
| 2026-12-29 | Paddling rivers come first when not all gauges fit |
| 2026-12-29 | Collection once a day is enough for now |
| 2026-12-29 | Rivers are collected the way the reservoirs really are: by the scheduled task on the owner's computer, with GitHub as the backup (the owner's correction of the draft) |
| 2026-12-29 | No collection on GitHub: the scheduled task on the owner's computer is the only one, for reservoirs and rivers |
| 2026-12-29 | After seeing it live: the page must not scroll when wheel zooming reaches its end, the menu shows its whole text, and the chosen basin is highlighted on the map |

## Rollout

1. Registry and collection: one morning run from the owner's computer and new instructions for the scheduled task.
2. The list on `/reky/`, without a link from the header.
3. Map and zoom.
4. Header switch, methodology text, sitemap. This is the launch.

Rollback: remove the header link, the river half of `pnpm scrape:local`, and give the scheduled task its old instructions; the reservoir page does not depend on any of them.

## Appendix: paddling rivers

The first content of `registry/paddling-rivers.json`: 52 rivers with 227 of ČHMÚ's 548 gauges, checked against ČHMÚ's names on 2026-12-29. It is the author's proposal, for the owner to change.

| Basin | Rivers |
|---|---|
| Vltava | Vltava (first: Vyšší Brod), Teplá Vltava, Malše, Lužnice, Nežárka, Otava, Vydra, Křemelná, Blanice, Volyňka, Sázava, Želivka, Berounka, Mže, Radbuza, Úhlava, Úslava, Střela, Kocába |
| Ohře | Ohře, Teplá, Ploučnice |
| Labe | Labe, Úpa, Metuje, Orlice, Divoká Orlice, Tichá Orlice, Chrudimka, Doubrava, Jizera, Kamenice (gauges Josefův Důl and Bohuňovsko-Jesenný), Lužická Nisa, Smědá |
| Morava | Morava, Moravská Sázava, Desná (gauges Kouty nad Desnou and Šumperk tok), Bečva, Vsetínská Bečva, Rožnovská Bečva, Dyje, Moravská Dyje, Svratka, Svitava, Jihlava, Oslava |
| Odra | Odra, Opava, Moravice, Ostravice, Olše, Bělá (gauges Jeseník and Mikulovice) |
