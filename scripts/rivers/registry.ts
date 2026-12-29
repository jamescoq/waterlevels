/**
 * Builds registry/rivers.json from ČHMÚ's open data (river-data-collection spec, "Gauge
 * registry").
 *
 *   pnpm rivers:registry [--refresh]
 *
 * Fetches robots.txt, ČHMÚ's two gauge lists and the flow-duration curve of every gauge: about
 * 550 requests, one at a time and half a second apart, some 6 minutes. Run it by hand, about
 * once a year or when ČHMÚ adds gauges (the daily run names them) or registry/paddling-rivers.json
 * changes. The two lists are fetched on every run. The curves are cached in .cache/rivers/, so a
 * later run asks only for the curves of new gauges; pass --refresh to fetch all of them again.
 */
import { readFile, writeFile } from "node:fs/promises";
import { cachedFetcher } from "../../src/rivers/cache.ts";
import {
  chmiUrls,
  parseCurve,
  parseGaugeDetails,
  parseGaugeList,
  type ChmiCurve,
} from "../../src/rivers/chmi.ts";
import { buildRiverRegistry, gaugesOf } from "../../src/rivers/registry.ts";
import { BOT_TOKEN, CHMI_MIN_GAP_MS } from "../../src/scraper/config.ts";
import { PoliteClient } from "../../src/scraper/http.ts";
import { policyFromResponse } from "../../src/scraper/robots.ts";
import {
  PaddlingListSchema,
  RiverRegistrySchema,
  type RiverRegistry,
} from "../../src/shared/rivers.ts";

const FILE = "registry/rivers.json";
const PADDLING_FILE = "registry/paddling-rivers.json";
const CACHE_DIR = ".cache/rivers";
const refresh = process.argv.includes("--refresh");

const client = new PoliteClient({ minGapMs: CHMI_MIN_GAP_MS });
const files = cachedFetcher({ get: (url) => client.get(url), dir: CACHE_DIR });

async function fetchJson(url: string, options: { cache: boolean }): Promise<unknown> {
  const text = await files.get(url, options);
  if (text === null) throw new Error(`${url}: 404`);
  return JSON.parse(text);
}

/** One gauge per line, so a rebuild shows which gauges changed. */
export function formatRegistry(registry: RiverRegistry): string {
  const { gauges, ...head } = registry;
  const lines = gauges.map((g) => JSON.stringify(g)).join(",\n");
  return `${JSON.stringify(head).slice(0, -1)},"gauges":[\n${lines}\n]}\n`;
}

async function main() {
  const robots = await client.get(chmiUrls.robots);
  const policy = policyFromResponse(robots.status, robots.body, BOT_TOKEN);
  console.log(`robots.txt: ${policy.summary}`);
  for (const url of [chmiUrls.gaugeList, chmiUrls.gaugeDetails, chmiUrls.curve("x")]) {
    if (!policy.isAllowed(new URL(url).pathname)) {
      throw new Error(`${url} is disallowed by robots.txt; nothing was fetched.`);
    }
  }

  // The two lists are asked for on every run: they are what a rebuild is for.
  const gauges = parseGaugeList(await fetchJson(chmiUrls.gaugeList, { cache: false }));
  const details = parseGaugeDetails(await fetchJson(chmiUrls.gaugeDetails, { cache: false }));
  const curves = new Map<string, ChmiCurve | null>();
  for (const [i, gauge] of gauges.entries()) {
    const text = await files.get(chmiUrls.curve(gauge.objId), { cache: !refresh });
    curves.set(gauge.objId, text === null ? null : parseCurve(JSON.parse(text)));
    if ((i + 1) % 100 === 0) console.log(`  ${i + 1} of ${gauges.length} curves`);
  }

  const paddling = PaddlingListSchema.parse(JSON.parse(await readFile(PADDLING_FILE, "utf8")));
  const registry = RiverRegistrySchema.parse(
    buildRiverRegistry({ gauges, details, curves, paddling, builtAt: new Date().toISOString() }),
  );
  await writeFile(FILE, formatRegistry(registry));

  const onPaddling = new Set(paddling.rivers.flatMap((entry) => gaugesOf(entry, registry.gauges)));
  console.log(
    `${FILE}: ${registry.gauges.length} gauges, ${registry.gauges.filter((g) => g.curve).length} with a flow-duration curve, ` +
      `${registry.gauges.filter((g) => g.flood).length} with flood stages, ` +
      `${onPaddling.size} on ${paddling.rivers.length} paddling rivers; ${files.requests + 1} requests, ` +
      `${files.fromCache} curves from the cache (--refresh fetches them again)`,
  );
}

if (process.argv[1]?.endsWith("/registry.ts")) await main();
