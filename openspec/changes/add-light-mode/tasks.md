# Tasks: a light mode and a prominent switch between the maps

## 1. Modes

- [x] 1.1 `src/web/theme.ts` in every page's head; follows the device, remembers a choice against it, survives refused storage. Verify `src/web/theme.test.ts`.
- [x] 1.2 All colours are tokens with two values and readable in both modes. Verify `src/web/styles.test.ts`.
- [x] 1.3 Light relief from `pnpm map:build`. Verify `test/map-assets.test.ts`.

## 2. Strip

- [x] 2.1 Strip with both maps on every page. Verify `App.test.tsx`, `RiverApp.test.tsx`, `src/shared/pages.test.ts`, `e2e/theme.spec.ts` ("strip with both maps").

## 3. Texts and checks

- [x] 3.1 Methodology: "Světlý a tmavý vzhled". Verify `e2e/site.spec.ts`.
- [x] 3.2 Both modes on desktop and phone: device setting, button, no flash, without JavaScript, axe. Verify `e2e/theme.spec.ts`.
- [x] 3.3 Lint, types, unit and browser tests pass.
- [x] 3.4 Measured 2026-12-29 against the previous version with the same data, on an emulated phone (4× slower processor, 1.6 Mbit/s), medians of 5: largest contentful paint 0.68 s (before 0.63 s) on the home page and 1.18 s (1.12 s) on the river page.
- [x] 3.5 Look at the pages in both modes; independent review.
