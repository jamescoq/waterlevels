# Tasks: stop rating storage zones of zero height

## 1. Status

- [x] 1.1 Add `permanentLevel` to `StatusInput` and the "Jen hladina" rule for a zero-height storage zone after "Plánované snížení"; verify unit tests in `src/shared/status.test.ts` for 0 %, 100 % with retention, a blank fill, precedence and an unknown permanent pool

## 2. Build

- [x] 2.1 Pass the permanent pool to `deriveStatus` and leave the zone's fill and volumes out of `latest.json` for these stations; verify a unit test in `src/derive/latest.test.ts` with Povodí Moravy's readings for Střední nádrž on 4 Dec (170.00 m, 0 %) and 29 Nov 2026 (170.14 m, 100 %)
- [x] 2.2 Add `zero-height-zone` to the `levelOnlyReason` enum in the `latest.json` schema; verify `pnpm typecheck` and the derive tests parse the output

## 3. Page

- [x] 3.1 Show the zero-height note on the card and in the station-page description; verify `src/web/model.test.ts` and `src/site/site.test.ts`
- [x] 3.2 Update the "Jen hladina" explanation on the methodology page, in the FAQ and in `llms.txt`; verify the FAQ tests in `src/web/faq.test.ts` (counts and least-filled list without Střední nádrž)
- [x] 3.3 Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm e2e`; verify all pass

## 4. After merge

- [ ] 4.1 After the next deploy, open https://stavvody.cz/nadrz/nove-mlyny-stredni-nadrz/; verify it shows "Jen hladina", no percentage and the zero-height note
