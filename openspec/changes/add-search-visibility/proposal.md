# Proposal: make stavvody.cz findable in search engines and AI assistants

Status: approved by the owner on 2026-11-30 ("Go with the plan").

## Why

The site renders everything in the browser. Without JavaScript the home page is an empty `<div id="app">` and one line saying JavaScript is needed. AI crawlers (ChatGPT, Claude, Perplexity) do not run JavaScript, so they see no reservoirs and no numbers; Google runs it later and less reliably. The site also has no `robots.txt`, no sitemap, no link previews and no structured data. People search for single reservoirs ("Lipno hladina", "Orlík stav vody"), but a reservoir exists only as a `?stanice=` parameter on the one page.

## What Changes

- Every page is built with the day's data already in its HTML, so it reads completely without JavaScript. The browser takes over the same markup.
- A page per shown station at `https://stavvody.cz/nadrz/{slug}/`, with its own title, description and link preview, opening with that station's card. Selecting a station changes the address to its page. Old `?stanice=` links lead to the station page.
- A short "Časté otázky" section on the home page, answered from the day's numbers.
- Canonical addresses, link-preview tags and a share image, and structured data (the site as a daily-updated dataset; each station as a reservoir; the FAQ).
- `robots.txt` open to all crawlers including AI crawlers, a daily `sitemap.xml`, `llms.txt` and a daily plain-text summary of all stations (`/stav.md`) that AI tools can read and cite.
- A plain 404 page for unknown addresses.
- Visit counting records the page path, so visits to station pages show in the dashboard per station.

Out of scope: an English version, history pages, paid search, link building, the search consoles themselves (the owner adds the site to Google Search Console and Bing Webmaster Tools; tasks list the steps).

## Capabilities

### New Capabilities

- `search-visibility`: what search engines and AI tools can read on the site: prerendered pages, station pages, metadata, structured data, crawler files and the FAQ.

### Modified Capabilities

- `station-detail`: the shareable link becomes the station's page address.
- `visit-statistics`: a visit records the page path; a visit through an old `?stanice=` link counts as a visit to the station page.

## Impact

- Build: `pnpm build` gains a prerender step after the Vite build; it reads `public/data/latest.json` (written by `pnpm derive`) and writes the station pages, `404.html`, `sitemap.xml` and `stav.md` into `dist/`.
- Front end: `App` can start from data embedded in the page, reads the selected station from the path, and changes the path on selection.
- Page weight: each page embeds the day's data (about 12 KB gzipped), which replaces the separate `latest.json` request.
- New dependency: `preact-render-to-string`.
