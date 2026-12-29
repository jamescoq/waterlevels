/**
 * Builds registry/rivers.json from ČHMÚ's open data (river-data-collection spec, "Gauge
 * registry").
 *
 *   pnpm rivers:registry [--refresh]
 *
 * Fetches robots.txt, ČHMÚ's two gauge lists and the flow-duration curve of every gauge: about
 * 550 requests, one at a time and half a second apart, some 6 minutes. Run it by hand, about
 * once a year or when ČHMÚ adds gauges (the daily run names them) or registry/paddling-rivers.json
 * changes. Fetched files are cached in .cache/rivers/; pass --refresh to fetch them again.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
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
/** Cached in place of a file ČHMÚ does not have. */
const MISSING = "404";
const refresh = process.argv.includes("--refresh");

const client = new PoliteClient({ minGapMs: CHMI_MIN_GAP_MS });
let requests = 0;

/** The file's text, or null when ČHMÚ has none (404). Throws on any other failure. */
async function fetchCached(url: string): Promise<string | null> {
  const cached = join(CACHE_DIR, new URL(url).pathname.replaceAll("/", "_"));
  if (!refresh) {
    try {
      const text = await readFile(cached, "utf8");
      return text === MISSING ? null : text;
    } catch {
      // Not cached yet.
    }
  }
  requests += 1;
  const result = await client.get(url);
  if (result.status !== 200 && result.status !== 404) {
    throw new Error(`${url}: ${result.status ?? result.error}`);
  }
  const text = result.status === 404 ? null : result.body;
  await mkdir(dirname(cached), { recursive: true });
  await writeFile(cached, text ?? MISSING);
  return text;
}

async function fetchJson(url: string): Promise<unknown> {
  const text = await fetchCached(url);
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
  requests += 1;
  const policy = policyFromResponse(robots.status, robots.body, BOT_TOKEN);
  console.log(`robots.txt: ${policy.summary}`);
  for (const url of [chmiUrls.gaugeList, chmiUrls.gaugeDetails, chmiUrls.curve("x")]) {
    if (!policy.isAllowed(new URL(url).pathname)) {
      throw new Error(`${url} is disallowed by robots.txt; nothing was fetched.`);
    }
  }

  const gauges = parseGaugeList(await fetchJson(chmiUrls.gaugeList));
  const details = parseGaugeDetails(await fetchJson(chmiUrls.gaugeDetails));
  const curves = new Map<string, ChmiCurve | null>();
  for (const [i, gauge] of gauges.entries()) {
    const text = await fetchCached(chmiUrls.curve(gauge.objId));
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
      `${onPaddling.size} on ${paddling.rivers.length} paddling rivers; ${requests} requests`,
  );
}

if (process.argv[1]?.endsWith("/registry.ts")) await main();
