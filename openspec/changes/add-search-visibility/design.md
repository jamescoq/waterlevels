# Design: search visibility

## Context

The site is static on GitHub Pages and rebuilt after every daily scrape (`deploy.yml`: `pnpm derive`, then `pnpm build`). The front end is Preact. Every visitor sees the same data for a day, so pages can be fully rendered at build time without a server.

## Decisions

### 1. Prerender at build time with a Node script

`pnpm build` runs `vite build` for the browser, then `tsx scripts/site/prerender.ts`. The script imports `App` directly (through `src/web/ssr.tsx`; `tsx` compiles the JSX with the project's tsconfig), reads `dist/data/latest.json`, the registry's coordinates and the built `dist/index.html`, renders each page to a string with `preact-render-to-string`, and writes it into the template together with the page's head tags. The pure parts (head tags, page assembly, sitemap, `stav.md`) live in `src/site/` and are unit-tested.

This works because the app's browser-only code (fetch, `location`, `history`, `matchMedia`) runs only in effects and event handlers, which `renderToString` never calls. A separate `vite build --ssr` was planned first; importing the source is simpler and needs no second bundle. CI builds from the fixture data (`pnpm dev:data`), the deploy from `pnpm derive`; the script stops with a clear message when `latest.json` is missing.

The page's clock during prerendering is `builtAt`. The browser renders again with its own clock, so staleness (36 hours) still applies after the build.

Rejected: a headless browser taking snapshots (slow, a second toolchain in CI); hand-written static HTML (drifts from the app).

### 2. Data embedded in the page

Each page carries the day's `latest.json` in `<script type="application/json" id="initial-data">`. `main.tsx` reads it and renders `App` with it at once, so the browser's first render matches the prerendered markup instead of replacing it with the loading skeleton. Preact's `render` reuses the existing DOM. Without embedded data (the Vite dev server) `App` fetches `latest.json` as before. This adds about 12 KB gzipped to each HTML page and saves the separate request.

### 3. Station pages at /nadrz/{slug}/

The slug is the station id without its source prefix (`pvl-orlik` → `orlik`); the build fails if two shown stations share a slug. Each station page is the full app with that station selected and the detail tab open, so it works exactly like selecting the station on the home page.

- Title: `{name} – aktuální stav vody, hladina a naplnění | Stav nádrží`.
- Description: one sentence from the day's data, e.g. `VD Orlík (Vltava): zásobní prostor naplněn na 20 %, hladina 334,89 m n. m. (23. 11. 2026). Denně aktualizovaná data Povodí Vltavy, neoficiální přehled.` A station whose Povodí is not collected says so and claims no daily data.
- Selecting a station anywhere replaces the address with its page (`history.replaceState`, so the back button still leaves the site).
- `?stanice={id}` on any page: `main.tsx` replaces the address with the station page before the first render and before the visit is counted. An unknown id is dropped from the address and selects nothing.
- Unknown paths get `404.html` ("Stránka nenalezena", link to the map, `noindex`, no script or data), which GitHub Pages serves for missing files. `vite preview` would answer every path with the home page, so a small preview plugin in `vite.config.ts` answers like GitHub Pages (404 page with status 404, redirect to the trailing slash), and the browser tests check the real behaviour.

### 4. Head tags

Every page gets `<link rel="canonical">`, a description, Open Graph (`og:type`, `og:site_name` "Stav nádrží", `og:locale` cs_CZ, title, description, url, image 1200×630) and `twitter:card` `summary_large_image`. The share image `public/og.png` is one static picture (relief map and the site name), rendered once by `pnpm og:build` with the site's fonts and committed. The river page has its own, `public/og-reky.png`, from the same script: the rivers and the gauges in one colour. A daily image with the day's numbers would need fonts and a renderer in CI; not worth it for v1.

### 5. Structured data (JSON-LD)

- Home: `WebSite`; `Dataset` (name, description, url, `spatialCoverage` Czechia, `temporalCoverage` from the first snapshot, `dateModified` = `builtAt`, `isAccessibleForFree`, `isBasedOn` the five Povodí portals, `distribution` = `latest.json` and `stav.md`, `creator` = the site); `FAQPage` for the visible FAQ.
- Station page: `Reservoir` (name, url, `geo` from the registry, `containedInPlace` Czechia, `additionalProperty` for fill, level and measurement time when known) and `BreadcrumbList` (Stav nádrží › station; there are no Povodí pages to link in between).
- River page: `Dataset` (`dateModified` = the last river collection, `distribution` = `rivers.json`) and `BreadcrumbList`. `isBasedOn` names ČHMÚ's open data with its CC BY 4.0 licence. There is no `temporalCoverage`: only the latest reading is kept.
- No licence is claimed for the Povodí data; its terms are the Povodí enterprises'. None is claimed for the site's own river summary either.

### 6. FAQ on the home page

Five questions under the map and list, answers built from the day's view model (`src/web/faq.ts`): how full the reservoirs are today, which rated stations are lowest, which are above the storage level, why some circles are grey, and how often and from where the data comes. Counts follow a colon ("nízká zásoba: 11 nádrží") so no Czech verb has to agree with a number. Station pages show the same section (it is part of the app), but only the home page carries the `FAQPage` markup.

### 7. Crawler and AI files

- `robots.txt`: allow everything, including AI crawlers; point to the sitemap.
- `sitemap.xml`: home, methodology and every station page, `lastmod` = the build date.
- `llms.txt` (static): what the site is, that it is unofficial, and links to `stav.md`, the methodology and `latest.json`.
- `stav.md` (built daily): the headline, the summary numbers, and a table of every station by Povodí with status, fill, level and measurement time, plus the source and disclaimer.

### 8. Layout stability of the prerendered page

Prerendered text is painted before the web fonts arrive, so the swap to Inter and Outfit moved the page (CLS 0.13 in mobile Lighthouse). Fallback faces sized like the web fonts (`Inter Fallback`, `Outfit Fallback`: Arial with `size-adjust` and ascent/descent overrides, widths measured on Czech text) bring it to 0.02 or less. Until the map's shapes load, its placeholder shows the relief image at exactly the map's size, and the drawn map keeps the same image behind it, so the relief painted from the HTML stays the page's largest element instead of waiting for the script.

### 9. Changes reported through IndexNow

Seznam and Bing accept reports of changed pages through IndexNow; Google does not take part. The build writes `page-versions.json`, a hash of each page's text by path. `deploy.yml` compares it with the live one before the deploy and reports the difference after it, so a failed deploy is reported by the next one and a repeated deploy reports nothing. The live file is the only memory needed: no server, secret or commit.

- One engine gets the report, because IndexNow passes it on to all that take part (also Yandex, Naver and others) and asks not to be told the same twice. Seznam first, Bing when it does not accept.
- A station's version is its title and description, which carry its values; its page also lists every other station, so hashing the whole page would report all of them whenever one changes.
- The key is a constant in the public repository and is served at `/{key}.txt`. It allows nothing but reporting this site's own addresses.
- The reporting job runs the script with Node alone, without installing packages, and can only warn.

Rejected: reporting the whole sitemap on every deploy (two or more a day; the engines ask for changed pages only).

## Risks

- Station pages are near-duplicates apart from the card and the head. Mitigation: unique title, description and canonical per page, and the card is in the HTML.
- Prerendered layout is the desktop layout; phones switch on first render (the map is drawn only in the browser anyway, so the visible shift is the hero hint and tab labels).
- Mobile Lighthouse counts the web fonts the visible text now requests (about 290 KB in ten files, Latin and Latin Extended for five weights) into first paint: LCP stays about 2.9 s on the home page, the same as before this change, and 3.2 s on a station page. Fewer font files (dropping weights or subsets) is the lever; it changes the design, so it is left for a separate decision.
