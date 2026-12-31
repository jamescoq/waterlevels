/**
 * Refreshes the numbers in registry/povodi-gauges.json from the Povodí's pages: mean flow and
 * Q355 of every used gauge, and the flood stages of the new ones.
 *
 *   pnpm rivers:povodi [--refresh]
 *
 * Which station is which is decided by hand in that file; this script never changes it. It asks
 * each Povodí for robots.txt and its overview page, then for one page per new gauge (about 110),
 * two seconds apart. Those pages are cached in .cache/povodi/; pass --refresh to fetch them again.
 * Run it by hand after adding a gauge, or about once a year.
 */
import { readFile, writeFile } from "node:fs/promises";
import { cachedFetcher } from "../../src/rivers/cache.ts";
import { parseFloodStages, parseRiverOverview } from "../../src/rivers/povodi-page.ts";
import { POVODI_PORTALS, fetchOverview, gaugePage } from "../../src/rivers/povodi.ts";
import { checkPovodiRegistry } from "../../src/rivers/povodi-registry.ts";
import { PoliteClient } from "../../src/scraper/http.ts";
import { PovodiRegistrySchema, povodiKey, type PovodiRegistry } from "../../src/shared/povodi.ts";
import { RiverRegistrySchema } from "../../src/shared/rivers.ts";

const FILE = "registry/povodi-gauges.json";
const refresh = process.argv.includes("--refresh");

/** One station per line, so a change shows which one it is. */
function formatRegistry({ schemaVersion, builtAt, ...lists }: PovodiRegistry): string {
  const list = (name: keyof typeof lists) =>
    `"${name}":[\n${lists[name].map((s) => JSON.stringify(s)).join(",\n")}\n]`;
  return `{"schemaVersion":${schemaVersion},"builtAt":"${builtAt}",${(["pairs", "gauges", "ignored"] as const).map(list).join(",\n")}}\n`;
}

async function main() {
  const registry = JSON.parse(await readFile(FILE, "utf8")) as PovodiRegistry;
  const client = new PoliteClient();

  await Promise.all(
    POVODI_PORTALS.map(async (portal) => {
      const source = portal.code;
      const page = await fetchOverview(portal, { fetcher: client }, ["Mereni.aspx"]);
      if (!page.ok) throw new Error(`${portal.name}: ${page.reason}`);
      const rows = new Map(parseRiverOverview(page.html).map((r) => [r.id, r]));
      const mine = <T extends { source: string }>(list: T[]) =>
        list.filter((s) => s.source === source);
      for (const station of [...mine(registry.pairs), ...mine(registry.gauges)]) {
        const row = rows.get(station.id);
        if (!row) throw new Error(`${povodiKey(station)} is not on the overview page.`);
        if (row.unreadable !== null) throw new Error(row.unreadable);
        station.meanFlow = row.meanFlow;
        station.q355 = row.q355;
      }
      const pages = cachedFetcher({
        get: (url) => client.get(url),
        dir: `.cache/povodi/${source}`,
      });
      for (const gauge of mine(registry.gauges)) {
        const html = await pages.get(gaugePage(gauge)!, { cache: !refresh });
        if (html === null) throw new Error(`${povodiKey(gauge)}: 404`);
        gauge.flood = parseFloodStages(html);
      }
      console.log(`${source}: ${rows.size} stations read`);
    }),
  );

  registry.builtAt = new Date().toISOString();
  const checked = PovodiRegistrySchema.parse(registry);
  const rivers = RiverRegistrySchema.parse(
    JSON.parse(await readFile("registry/rivers.json", "utf8")),
  );
  await writeFile(FILE, formatRegistry(checked));
  const problems = checkPovodiRegistry(checked, rivers);
  const withFlood = checked.gauges.filter((g) => g.flood).length;
  console.log(
    `${FILE}: ${checked.pairs.length} pairs, ${checked.gauges.length} new gauges (${withFlood} with flood stages), ${checked.ignored.length} left out`,
  );
  if (problems.length > 0) {
    console.error(problems.join("\n"));
    process.exitCode = 1;
  }
}

await main();
