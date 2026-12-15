# Proposal: scrape from the owner's computer

Status: requested by the owner on 2026-12-15; the 36-hour rule for failed sources awaits their review in the pull request.

## Why

Povodí Moravy has not answered GitHub's runners since 11 December 2026 ("robots.txt unreachable"), and Povodí Ohře blocks them. Both answer from a Czech connection. The owner can run the scrape locally, but only through several git commands, Ohře is skipped, and the next GitHub run hides the values again because it records the source as failed.

## What Changes

- `pnpm scrape:local` collects the data from the owner's computer, pushes the snapshot to the `data` branch and starts the deploy. `--dry-run` publishes nothing.
- A local run also collects Povodí Ohře, at most once a day. GitHub's runs still send it no request.
- A second run on one day replaces the snapshot, except that a source it could not collect keeps the values of the earlier run.
- The site shows a source that the latest run could not collect from the newest snapshot that has it, until that snapshot or the measurement is 36 hours old. Before, its stations turned "Bez dat" at once.
- `deploy.yml` no longer lists pushes to `data` as a trigger. It never worked: GitHub reads the workflow from the pushed branch, and `data` has none.

Out of scope: a machine that runs the scrape on a schedule, and finding out why GitHub's runners cannot reach Povodí Moravy.

## Capabilities

### Modified Capabilities

- `water-data-collection`: local runs, several runs on one day, sources paused only for GitHub.
- `station-status`: "Bez dat" follows the 36-hour rule when a source fails.
- `station-detail`: the note for a paused source that has last known values.

## Impact

- New `src/scraper/local.ts` and `src/scraper/merge.ts`; `scrape.ts` exports its run; `reparse` accepts local archives.
- `src/derive/latest.ts` picks the snapshot per source.
- The failure alert counts merged snapshots, so a day with a successful local run does not count as a day without data.
