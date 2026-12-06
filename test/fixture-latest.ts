/** latest.json built from the saved portal pages in test/fixtures, as on 2026-11-22 11:00. */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { buildLatest } from "../src/derive/latest.ts";
import { collect, type PageFetcher } from "../src/scraper/collect.ts";
import { loadRegistry } from "../src/scraper/output.ts";
import { SOURCES } from "../src/scraper/sources.ts";
import type { Latest } from "../src/shared/latest.ts";

export const ROOT = join(import.meta.dirname, "..");
export const FIXTURE_NOW = new Date("2026-11-22T11:00:00+01:00");

const fixtures: PageFetcher = {
  async get(url) {
    const source = SOURCES.find((s) => url.startsWith(new URL("/", s.baseUrl).href))!;
    const page = url.endsWith("Prehled.aspx")
      ? "overview"
      : url.endsWith("Objemy.aspx")
        ? "volumes"
        : null;
    const body = page
      ? await readFile(join(ROOT, "test/fixtures", source.code, `${page}.html`), "utf8")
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

export async function fixtureLatest(): Promise<Latest> {
  const { registry, overrides } = await loadRegistry(join(ROOT, "registry"));
  const result = await collect({
    fetcher: fixtures,
    registry,
    overrides,
    now: FIXTURE_NOW,
    sleep: async () => {},
  });
  if (!result.ok) throw new Error(result.reason);
  return buildLatest({ registry, overrides, snapshots: [result.snapshot], now: FIXTURE_NOW });
}
