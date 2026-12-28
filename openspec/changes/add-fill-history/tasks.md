# Tasks: fill history on the station card

Constraints for every task: Czech interface text exactly as quoted; no new dependency; no new portal requests; `latest.json` unchanged.

## 1. History files

- [x] 1.1 Add `HistorySchema` `{ schemaVersion: 1, id, dates: string[], fillPct: number[] }` and `historyPath(id)` in `src/shared/history.ts`, and `buildHistories({ registry, snapshots }): History[]` in `src/derive/history.ts`; verify `src/derive/history.test.ts`: order, measurement date instead of scrape date, repeated reading, later snapshot wins, missing days left out, undefined and zero-height zones empty, hidden stations left out
- [x] 1.2 Write the files from `pnpm derive` (all snapshots; `latest.json` still from the last 31) and `pnpm dev:data` (35 synthetic days with a gap); verify both commands and that `latest.json` from the `data` branch is the same as before apart from `builtAt`

## 2. Card

- [x] 2.1 Add the chart's logic in `src/web/history.ts` (`chartPoints`, `segments`, `nearestIndex`, `summaryText`) and `loadHistory` in `src/web/data.ts`; verify `src/web/history.test.ts`, with values over 100 %, gaps, plurals and a period without a day 30 days back
- [x] 2.2 Add `FillHistory.tsx` under the change since yesterday; verify `src/web/App.test.tsx`: chart, arrow keys, "Jen hladina" without a request, empty history, failed load, switching stations while a file loads
- [x] 2.3 Verify in `e2e/site.spec.ts` on desktop and phone: pointer and keyboard reading, axe without violations, nothing overflows

## 3. Texts

- [x] 3.1 Explain the history on the methodology page and mention the files in the README; verify by reading `/metodika/`

## 4. Finish

- [x] 4.1 Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm e2e`; verify all pass
- [x] 4.2 Build from the real `data` branch and look at Orlík, Vranov, Nechranice, Lipno 2 and Bílsko on desktop and phone

## 5. After merge

- [ ] 5.1 After the next deploy, open https://stavvody.cz/nadrz/vranov/; verify the chart ends with the last collected day
