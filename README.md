# stavvody.cz

A one-page map of how full Czech reservoirs are today, built from the public reservoir portals of the five Povodí state enterprises. Personal, non-commercial and unofficial. Work in progress.

- What the site does and how it is built: [`openspec/changes/launch-reservoir-map-v1/`](openspec/changes/launch-reservoir-map-v1/) (proposal, specs, design, tasks)
- Visual design reference: [`design/`](design/)

## Development

Requires Node.js 22 and pnpm.

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
```

`pnpm dev:data && pnpm build` builds the site from the saved test pages: Vite builds the app, then `scripts/site/prerender.ts` writes the home page, a page per reservoir (`/nadrz/{name}/`), `404.html`, `sitemap.xml` and `stav.md` with the data already in the HTML. `pnpm preview` serves the result like GitHub Pages; `pnpm e2e` runs the browser tests against it. `pnpm og:build` renders the share image `public/og.png` again after the map or the stations change.

`pnpm probe` fetches robots.txt, the overview and the volumes page from each of the five portals (15 requests) and writes a report to `probe-out/`. Run it sparingly.

## Deployment

GitHub Actions publishes the site to GitHub Pages:

- `scrape.yml` runs daily at 07:17 UTC, commits the snapshot to the `data` branch and calls `deploy.yml`.
- `deploy.yml` builds `latest.json` and the fill history of each station (`history/{station id}.json`) from the `data` branch (`pnpm derive`), builds the site and deploys it. It also runs on every push to `main`.

### Scrape from your computer

When a portal does not answer GitHub's runners, run the scrape from a Czech connection:

```bash
pnpm scrape:local
```

It checks out the `data` branch into `data/` (git-ignored), collects the sources, pushes the snapshot and starts the deploy with the [GitHub CLI](https://cli.github.com/). It also collects Povodí Ohře, which blocks GitHub's runners, at most once a day. `pnpm scrape:local --dry-run` collects, shows what would change and publishes nothing. The raw pages stay in `raw-pages/`.

A later run that cannot reach a source does not remove what an earlier one collected: the site shows those values until they are 36 hours old.

One-time setup in the repository settings: Pages source "GitHub Actions"; optionally the repository variable `GOATCOUNTER_HOST` (e.g. `stavvody.goatcounter.com`) to turn on visit counting, and the secret `HEALTHCHECK_URL` for the daily health-check ping.

## Data

The data belongs to Povodí Moravy, Odry, Ohře, Vltavy and Labe and is published by them without guarantee. This project is not affiliated with them.

Contact: stavvodycz@gmail.com

## Licence

The code is released under the [MIT licence](LICENSE). The licence does not cover the Povodí data or the map data, which keep their own terms.
