# Tasks: one layout for both maps

## 1. Shared parts

- [x] 1.1 Zoom, controls, drawing, counts, list tools and card behaviour in `src/web/map/`, used by both pages. Verify `src/web/map.test.ts`, `src/web/App.test.tsx`, `src/web/reky/RiverApp.test.tsx`.
- [x] 1.2 `latest.json` carries each station's true place. Verify `src/derive/latest.test.ts`.
- [x] 1.3 No schemas in the browser's script. Verify `src/shared/pages.test.ts`, "what the browser loads".

## 2. Rivers

- [x] 2.1 New names of the states, headline, one paragraph, counts above the map, legend without counts. Verify `src/web/reky/view.test.ts`, `RiverApp.test.tsx`, `src/site/site.test.ts`.
- [x] 2.2 A chosen basin narrows the list. Verify `RiverApp.test.tsx`.

## 3. Reservoirs

- [x] 3.1 Zoom, basins, circles and names while zooming. Verify `App.test.tsx`, `map.test.ts`, `e2e/site.spec.ts` ("zoom and basins on the reservoir map").
- [x] 3.2 Search, map's view, count, card in place of the list, sheet on phones. Verify `App.test.tsx`, `e2e/site.spec.ts`.
- [x] 3.3 Without JavaScript: the full list, no dead controls, a way back from a card. Verify `e2e/site.spec.ts`.

## 4. Texts and checks

- [x] 4.1 Methodology and `llms.txt` use the new names; the methodology says how reservoirs are sorted by Povodí. Verify by reading `/metodika/`.
- [x] 4.2 Lint, types, unit and browser tests pass.
- [x] 4.3 The reservoir page is not slower than before. Measured 2026-12-29 against the previous version with the same data, on an emulated phone (4× slower processor, 1,6 Mbit/s), medians of 5: largest contentful paint 0,63 s (before 0,63 s) on the home page and 1,12 s (1,43 s) on the river page; script 41 KB (46 KB) and 36 KB (62 KB) gzipped.
- [x] 4.4 Look at both pages on desktop and phone, compare with the approved mock-ups; independent review.
