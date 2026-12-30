# Portal page fixtures

Saved copies of the Povodí reservoir portal pages, used by the parser tests. One folder per source code (`pmo`, `pod`, `poh`, `pvl`, `pla`), each with:

| File | Page | Captured |
|---|---|---|
| `overview.html` | `Prehled.aspx` | 2026-11-22 10:39 Prague time |
| `volumes.html` | `Objemy.aspx` | 2026-11-22 10:39 Prague time |
| `detail.html` | `Mereni.aspx` for one station | 2026-11-22 |

Detail pages: Moravy – VD Dalešice (`id=14&oid=2`), Odry – VD Slezská Harta (`id=300021251&oid=1`), Ohře – VD Fláje (`id=2037&oid=2`), Vltavy – VD Bílsko (`id=BIBI&oid=1`), Labe – Bedřichov (`id=100&oid=1`).

The pages and their data belong to the respective Povodí state enterprises and are kept here unchanged, only for testing. The repository's MIT licence does not cover them.

Replace a fixture only when a portal changes its layout, and keep the parser tests passing against the new copy.

## rivers-latest.json

One real `rivers/latest.json` as `pnpm rivers` stores it on the data branch: the readings of all 548 river gauges, collected from ČHMÚ's open data (CC BY 4.0) on 2026-12-29 at 11:33 Prague time. `pnpm dev:data` builds `public/data/rivers.json` from it, with all times moved to the fixture day (2026-11-22), and the browser tests run against that.

## {pmo,pod,poh,pvl,pla}/rivers.html and pmo/river-gauge.html

The river pages of the Povodí ("Stavy a průtoky"), saved on 2026-12-30 about 11:20 Prague time. `rivers.html` is `Prehled.aspx` with only 4 to 8 of its rows kept, `river-gauge.html` the table of flood stages from `Mereni.aspx` of LG Raškov. They belong to the Povodí like the pages above.

## rivers-povodi.json

One `rivers/povodi.json` as `pnpm scrape:local` stores it: the river gauges of the five Povodí used on the site, read from the same day's full overview pages. `test/povodi-fixture.ts` moves its times to the day a test needs.
