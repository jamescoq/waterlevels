# stavvody.cz

A map of how full Czech reservoirs are today, built from the public reservoir portals of the five Povodí state enterprises, and a second, zoomable map of how much water flows in Czech rivers (`/reky/`), built from ČHMÚ's open data. Personal, non-commercial and unofficial. Work in progress.

- What the site does and how it is built: [`openspec/changes/launch-reservoir-map-v1/`](openspec/changes/launch-reservoir-map-v1/) (proposal, specs, design, tasks)
- The river map: [`openspec/changes/add-river-map/`](openspec/changes/add-river-map/)
- Visual design reference: [`design/`](design/)

## Development

Requires Node.js 22 and pnpm.

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
```

`pnpm dev:data && pnpm build` builds the site from the saved test pages: Vite builds the app, then `scripts/site/prerender.ts` writes the home page, a page per reservoir (`/nadrz/{name}/`), `404.html`, `sitemap.xml` and `stav.md` with the data already in the HTML. `pnpm preview` serves the result like GitHub Pages; `pnpm e2e` runs the browser tests against it. `pnpm og:build` renders the share images `public/og.png` and `public/og-reky.png` again after the map, the stations or the gauges change.

After each deploy, `deploy.yml` reports the pages whose text changed to Seznam (or Bing, when Seznam does not answer) through [IndexNow](https://www.indexnow.org); the engines pass the report on to each other. `src/site/indexnow.ts` explains how.

The river page is its own entry (`src/web/reky/`), prerendered from `public/data/rivers.json`; `pnpm dev:data` writes that file from a saved collection (`test/fixtures/rivers-latest.json`), `pnpm derive` from the `data` branch.

`pnpm probe` fetches robots.txt, the overview and the volumes page from each of the five portals (15 requests) and writes a report to `probe-out/`. Run it sparingly.

## Deployment

GitHub Actions publishes the site to GitHub Pages:

- `deploy.yml` builds `latest.json` and the fill history of each station (`history/{station id}.json`) from the `data` branch (`pnpm derive`), builds the site and deploys it. It runs on every push to `main` and when `pnpm scrape:local` starts it.
- `scrape.yml` collects the reservoirs on GitHub, by hand only. It has no schedule and is switched off in the repository (`gh workflow enable scrape.yml` before a run). It gets no data from Povodí Moravy and Ohře, which do not answer GitHub's runners, and it does not collect the rivers.

### Daily collection from your computer

The data are collected once a day from a Czech connection, by a scheduled task on the owner's computer. Nothing else collects them: on a day the computer is off, the site keeps the last values, and they are marked as out of date after 36 hours. The command is:

```bash
pnpm scrape:local
```

It checks out the `data` branch into `data/` (git-ignored), collects the sources, pushes the snapshot and starts the deploy with the [GitHub CLI](https://cli.github.com/). It collects Povodí Ohře at most once a day. `pnpm scrape:local --dry-run` collects, shows what would change and publishes nothing. The raw pages stay in `raw-pages/`.

A later run that cannot reach a source does not remove what an earlier one collected: the site shows those values until they are 36 hours old.

### Rivers

The river gauges come from ČHMÚ's open data (https://opendata.chmi.cz/hydrology/, CC BY 4.0), once a day:

- `pnpm scrape:local` collects them after it has published the reservoirs, pushes `rivers/latest.json` to the `data` branch and starts a second deploy.
- `pnpm rivers --data-dir data` runs the collection alone: one request per gauge, half a second apart, about five minutes. A second run on the same Prague day makes no request. A gauge that does not answer keeps its previous value; the run fails and changes nothing when fewer than 70 % of the gauges give a value or ten files in a row fail.
- `pnpm rivers:registry` rebuilds `registry/rivers.json` (names, positions, usual flows, flood thresholds, order on the map) from ČHMÚ's lists: about 550 requests and five minutes the first time. The two gauge lists are fetched on every run; the flow curves are cached in `.cache/rivers/`, so a later run asks only for the curves of new gauges (`--refresh` fetches all again). Run it by hand when ČHMÚ adds or renames gauges; a gauge that the registry lacks is not published and is named in the run's log.
- After ČHMÚ, `pnpm scrape:local` reads one overview page from each of the five Povodí and pushes `rivers/povodi.json`, with a deploy of its own. They fill in flows ČHMÚ lacks and add gauges it does not have. A Povodí that fails keeps its last values, the other four are published, and the command ends with an error naming it. Taking its line out of `POVODI_PORTALS` in `src/rivers/povodi.ts` stops the collection and removes its gauges from the site; the tests then name the count to change in the switch between the maps.
- `registry/povodi-gauges.json` says by hand which Povodí station is which ČHMÚ gauge, which is a new one, and which is left out and why. After a change run `pnpm rivers:povodi`: it reads mean flows, Q355 and flood stages (one page per new gauge, about 110, cached in `.cache/povodi/`), and checks the pairs.
- `registry/paddling-rivers.json` is a hand-made list of rivers people paddle. It only decides which gauges get a mark first when the map is zoomed out: one gauge per listed river, then the rest by mean flow. It holds no paddling limits, and the site never says whether a river can be paddled.
- `pnpm map:build` also writes `public/map/rivers-detail.json`, the finer river lines the river map loads when zoomed in (see [`scripts/map/README.md`](scripts/map/README.md)).
- `pnpm map:basins` writes `public/map/basins.json`, the outlines of the basins in the map's menu, from ČHMÚ's watersheds.

One-time setup in the repository settings: Pages source "GitHub Actions"; optionally the repository variable `GOATCOUNTER_HOST` (e.g. `stavvody.goatcounter.com`) to turn on visit counting, and the secret `HEALTHCHECK_URL` for the health-check ping of `scrape.yml`.

## Data

The data belongs to Povodí Moravy, Odry, Ohře, Vltavy and Labe and is published by them without guarantee. This project is not affiliated with them.

The river data come from the Czech Hydrometeorological Institute (ČHMÚ), open data under CC BY 4.0, unverified and without guarantee, and for some gauges from the Povodí, without guarantee. This project is not affiliated with ČHMÚ.

Contact: stavvodycz@gmail.com

## Licence

The code is released under the [MIT licence](LICENSE). The licence does not cover the Povodí data, ČHMÚ's data or the map data, which keep their own terms.
