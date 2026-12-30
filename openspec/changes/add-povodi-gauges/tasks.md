# Tasks: Povodí gauges on the river map

Test first in every task that changes behaviour.

## 1. Data

- [ ] 1.1 Parser of the river overview page: headings, numbers, dashes, notes, hour with the page's date. Verify with saved pages of all five Povodí in its tests.
- [ ] 1.2 `registry/povodi-gauges.json` with pairs, new gauges, places and flood limits, and its checks. Verify by the registry tests and by a list of all pairs and new gauges read by hand.
- [ ] 1.3 Collection into `rivers/povodi.json`, one Povodí independent of another. Verify by tests of every scenario in the spec, without the network.
- [ ] 1.4 `pnpm scrape:local` runs it last. Verify `src/scraper/local.test.ts` and one real run on the owner's computer.

## 2. Status

- [ ] 2.1 Joining the two sources and the estimated comparison. Verify `src/derive/rivers.test.ts`, `src/shared/river-status.test.ts`.
- [ ] 2.2 The agreement of 93 % is reproduced by a test over the ČHMÚ registry.

## 3. Page

- [ ] 3.1 Card: source, link, estimate, no 3-hour line. Verify `src/web/reky/RiverApp.test.tsx`.
- [ ] 3.2 Credits, methodology, `llms.txt`, description for search engines, no counts in the switch. Verify `src/site/site.test.ts` and by reading the pages.
- [ ] 3.3 Test data for local builds holds Povodí gauges. Verify `pnpm dev:data` and `e2e/rivers.spec.ts`.

## 4. Checks

- [ ] 4.1 Lint, types, unit and browser tests pass.
- [ ] 4.2 Load time of the river page is compared with today's and written here.
- [ ] 4.3 Both modes are looked at on desktop and phone; 20 new gauges are compared with their source pages.
- [ ] 4.4 Independent review.
