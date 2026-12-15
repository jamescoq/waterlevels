# Tasks: scrape from the owner's computer

- [x] 1 Keep a source from an earlier run of the day; verify `src/scraper/merge.test.ts`
- [x] 2 Show a source from its newest snapshot for 36 hours; verify `src/derive/latest.test.ts` for a failed and a paused source and for the 36-hour limit
- [x] 3 Collect Povodí Ohře only in local runs, once a day; verify `src/scraper/sources.test.ts`
- [x] 4 Add `pnpm scrape:local` with `--dry-run`; verify `src/scraper/local.test.ts` against a temporary repository
- [x] 5 Describe it in the README and update the methodology page; verify `pnpm e2e`
- [ ] 6 After merge, run `pnpm scrape:local`; verify that the snapshot records `pmo` and `poh` as "ok" and https://stavvody.cz shows their stations
- [ ] 7 After the next GitHub run, verify that those stations still show values
