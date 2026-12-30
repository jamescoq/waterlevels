/**
 * Development data: builds public/data/latest.json from the saved portal pages in
 * test/fixtures, as if collected on 2026-11-22, with a synthetic previous day so the change
 * since yesterday shows, and 35 synthetic days of fill history. Also builds public/data/rivers.json
 * from the saved river collections. For local development only; the deploy builds latest.json from the
 * data branch and overwrites this file.
 *
 *   pnpm dev:data
 *
 * The fixtures are from 2026-11-22, so the browser would show everything as "Bez dat" once
 * 36 hours have passed. In development, open the site with ?ted=2026-11-22T12:00 to set the
 * page's clock.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildHistories, writeHistories } from "../src/derive/history.ts";
import { buildLatest } from "../src/derive/latest.ts";
import { buildRivers } from "../src/derive/rivers.ts";
import { loadRiverRegistry } from "../src/rivers/run.ts";
import { collect, type PageFetcher } from "../src/scraper/collect.ts";
import { loadRegistry } from "../src/scraper/output.ts";
import { SOURCES } from "../src/scraper/sources.ts";
import { RiverReadingsSchema } from "../src/shared/rivers.ts";
import type { Snapshot } from "../src/shared/snapshot.ts";
import { fixturePovodi } from "../test/povodi-fixture.ts";

const now = new Date("2026-11-22T11:00:00+01:00");

const fixtures: PageFetcher = {
  async get(url) {
    const source = SOURCES.find((s) => url.startsWith(new URL("/", s.baseUrl).href))!;
    const page = url.endsWith("Prehled.aspx")
      ? "overview"
      : url.endsWith("Objemy.aspx")
        ? "volumes"
        : null;
    const body = page
      ? await readFile(join("test/fixtures", source.code, `${page}.html`), "utf8")
      : "";
    return {
      url,
      finalUrl: url,
      status: page ? 200 : 404,
      body,
      error: null,
      attempts: 1,
      durationMs: 0,
    };
  },
};

const { registry, overrides } = await loadRegistry();
const result = await collect({
  fetcher: fixtures,
  registry,
  overrides,
  now,
  sleep: async () => {},
});
if (!result.ok) throw new Error(result.reason);
const today = result.snapshot;

/** The same day 24 h earlier, with levels a few cm different, so changes show. */
const shift = (iso: string | null, days = 1) =>
  iso === null
    ? null
    : new Date(Date.parse(iso) - days * 24 * 3600_000).toISOString().replace(".000Z", "+00:00");
const yesterday: Snapshot = {
  ...today,
  date: "2026-11-21",
  fetchedAt: new Date(Date.parse(today.fetchedAt) - 24 * 3600_000).toISOString(),
  stations: Object.fromEntries(
    Object.entries(today.stations).map(([id, s], i) => [
      id,
      {
        ...s,
        measuredAt: shift(s.measuredAt),
        level: s.level === null ? null : Math.round((s.level - ((i % 7) - 3) * 0.04) * 100) / 100,
      },
    ]),
  ),
};

const latest = buildLatest({ registry, overrides, snapshots: [yesterday, today], now });
await mkdir("public/data", { recursive: true });
await writeFile("public/data/latest.json", JSON.stringify(latest));

/** Made-up fills for the 34 days before the fixtures, three of them missing. */
const HISTORY_DAYS = 34;
const MISSING = [9, 10, 11];
const earlier = Array.from({ length: HISTORY_DAYS }, (_, i) => HISTORY_DAYS - i)
  .filter((daysAgo) => !MISSING.includes(daysAgo))
  .map((daysAgo): Snapshot => ({
    ...today,
    stations: Object.fromEntries(
      Object.entries(today.stations).map(([id, s], i) => {
        const wave = 12 * (Math.sin(i + daysAgo / 6) - Math.sin(i));
        const storage =
          s.storage === "undefined-zone" || s.storage.filledPct === null
            ? s.storage
            : {
                ...s.storage,
                filledPct:
                  Math.round(Math.min(100, Math.max(0, s.storage.filledPct + wave)) * 100) / 100,
              };
        return [
          id,
          {
            ...s,
            storage,
            measuredAt: shift(s.measuredAt, daysAgo),
            volumesMeasuredAt: shift(s.volumesMeasuredAt, daysAgo),
          },
        ];
      }),
    ),
  }));
await writeHistories(
  "public/data/history",
  buildHistories({ registry, snapshots: [...earlier, today] }),
);
console.log(
  `public/data/latest.json: ${latest.stations.length} stations (development data from fixtures)`,
);

// The river page's data: one real collection from ČHMÚ (test/fixtures/rivers-latest.json) and one
// from the Povodí, with all times moved so that the newest measurement is from the fixture day's morning.
const NEWEST_RIVER_MEASUREMENT = "2026-11-22T09:30:00Z";
const collected = RiverReadingsSchema.parse(
  JSON.parse(await readFile("test/fixtures/rivers-latest.json", "utf8")),
);
const newest = Math.max(...Object.values(collected.gauges).map((g) => Date.parse(g.measuredAt)));
const moved = (iso: string) =>
  new Date(Date.parse(iso) + Date.parse(NEWEST_RIVER_MEASUREMENT) - newest).toISOString();
const rivers = buildRivers({
  registry: await loadRiverRegistry(),
  readings: {
    ...collected,
    collectedAt: moved(collected.collectedAt),
    gauges: Object.fromEntries(
      Object.entries(collected.gauges).map(([id, g]) => [
        id,
        { ...g, measuredAt: moved(g.measuredAt) },
      ]),
    ),
  },
  povodi: fixturePovodi(NEWEST_RIVER_MEASUREMENT),
  now,
});
await writeFile("public/data/rivers.json", JSON.stringify(rivers));
console.log(
  `public/data/rivers.json: ${rivers.gauges.length} gauges (real collections moved to the fixture day)`,
);
