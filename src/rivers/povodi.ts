/**
 * The daily reading of the Povodí's river gauges (river-data-collection spec, "Daily collection
 * from the Povodí"): one overview page of each Povodí, stored in rivers/povodi.json on the data
 * branch. The daily run is pnpm scrape:local, which calls runPovodi last.
 *
 * The five are independent: one that fails keeps its last values and does not stop the others.
 * One already read today is not asked again.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseRiverOverview, type RiverOverviewRow } from "./povodi-page.ts";
import {
  MIN_SHARE_OF_STATIONS,
  fetchPage,
  type LoadingRetryOptions,
  type PageFetcher,
} from "../scraper/collect.ts";
import { BOT_TOKEN } from "../scraper/config.ts";
import { PoliteClient } from "../scraper/http.ts";
import { LayoutError } from "../scraper/portals/mge.ts";
import { policyFromResponse } from "../scraper/robots.ts";
import {
  PovodiReadingsSchema,
  PovodiRegistrySchema,
  povodiKey,
  type PovodiCode,
  type PovodiReading,
  type PovodiReadings,
  type PovodiRegistry,
} from "../shared/povodi.ts";
import { RIVER_SOURCE_NAME } from "../shared/river-sources.ts";
import { pragueDate } from "../shared/snapshot.ts";

export interface PovodiPortal {
  code: PovodiCode;
  name: string;
  /** Root of "stavy a průtoky"; page names are appended to it. */
  baseUrl: string;
}

/**
 * Taking a line out stops the collection from that Povodí and removes its gauges and flows from
 * the site.
 */
export const POVODI_PORTALS: readonly PovodiPortal[] = [
  { code: "pla", name: RIVER_SOURCE_NAME.pla, baseUrl: "https://www.pla.cz/portal/sap/cz/pc/" },
  { code: "pvl", name: RIVER_SOURCE_NAME.pvl, baseUrl: "https://www.pvl.cz/portal/SaP/cz/pc/" },
  { code: "pmo", name: RIVER_SOURCE_NAME.pmo, baseUrl: "https://sap.pmo.cz/portal/SaP/cz/pc/" },
  { code: "pod", name: RIVER_SOURCE_NAME.pod, baseUrl: "https://www.pod.cz/portal/SaP/cz/pc/" },
  { code: "poh", name: RIVER_SOURCE_NAME.poh, baseUrl: "https://sap.poh.cz/portal/SaP/cz/pc/" },
];

export const POVODI_REGISTRY_FILE = "registry/povodi-gauges.json";
/** Relative to the data-branch checkout. */
export const POVODI_FILE = "rivers/povodi.json";

/** The station's own page at its Povodí; null when that Povodí is taken out. */
export function gaugePage(station: { source: PovodiCode; id: string; oid: string }): string | null {
  const portal = POVODI_PORTALS.find((p) => p.code === station.source);
  if (!portal) return null;
  const query = new URLSearchParams({ id: station.id, oid: station.oid });
  return new URL(`Mereni.aspx?${query}`, portal.baseUrl).href;
}

export async function loadPovodiRegistry(): Promise<PovodiRegistry> {
  return PovodiRegistrySchema.parse(JSON.parse(await readFile(POVODI_REGISTRY_FILE, "utf8")));
}

/** The stored file, or null when there is none or it cannot be used, as for ČHMÚ's readings. */
export async function readPovodiReadings(
  dataDir: string,
  warn: (reason: string) => void = () => {},
): Promise<PovodiReadings | null> {
  const path = join(dataDir, POVODI_FILE);
  const text = await readFile(path, "utf8").catch(() => null);
  if (text === null) return null;
  try {
    return PovodiReadingsSchema.parse(JSON.parse(text));
  } catch {
    warn(`${path} cannot be read; the readings of the Povodí are ignored.`);
    return null;
  }
}

type FetchOptions = LoadingRetryOptions & { fetcher: PageFetcher };

/**
 * Asks for robots.txt and, when it allows it, for the page with all of the portal's gauges.
 * `alsoRead` names further pages the caller is going to ask for; robots.txt must allow them too.
 */
export async function fetchOverview(
  portal: PovodiPortal,
  options: FetchOptions,
  alsoRead: readonly string[] = [],
): Promise<{ ok: true; html: string } | { ok: false; reason: string }> {
  const get = (url: string) => options.fetcher.get(url);
  const robots = await get(new URL("/robots.txt", portal.baseUrl).href);
  if (robots.status === null || robots.status >= 500) {
    return { ok: false, reason: `robots.txt unreachable (${robots.status ?? robots.error})` };
  }
  const url = new URL("Prehled.aspx", portal.baseUrl);
  const policy = policyFromResponse(robots.status, robots.body, BOT_TOKEN);
  for (const page of [url, ...alsoRead.map((name) => new URL(name, portal.baseUrl))]) {
    if (!policy.isAllowed(page.pathname)) {
      return { ok: false, reason: `${page.pathname} is disallowed by robots.txt` };
    }
  }
  const page = await fetchPage(url.href, get, options);
  return typeof page === "string" ? { ok: true, html: page } : { ok: false, reason: page.reason };
}

function readingOf(row: RiverOverviewRow): PovodiReading | null {
  const flow = row.flow !== null && row.flow >= 0 ? row.flow : null;
  if (row.measuredAt === null || (flow === null && row.level === null)) return null;
  return { measuredAt: new Date(row.measuredAt).toISOString(), flow, level: row.level };
}

type PortalOutcome =
  | {
      ok: true;
      gauges: Record<string, PovodiReading>;
      unregistered: string[];
      unreadable: string[];
    }
  | { ok: false; reason: string };

async function collectPortal(
  portal: PovodiPortal,
  registry: PovodiRegistry,
  options: FetchOptions,
): Promise<PortalOutcome> {
  const page = await fetchOverview(portal, options);
  if (!page.ok) return page;
  let rows: RiverOverviewRow[];
  try {
    rows = parseRiverOverview(page.html);
  } catch (err) {
    if (err instanceof LayoutError) return { ok: false, reason: `layout changed: ${err.message}` };
    throw err;
  }

  const keysOf = (stations: { source: PovodiCode; id: string }[]) =>
    new Set(stations.filter((s) => s.source === portal.code).map(povodiKey));
  const registered = keysOf([...registry.pairs, ...registry.gauges]);
  const ignored = keysOf(registry.ignored);

  const gauges: Record<string, PovodiReading> = {};
  const unregistered: string[] = [];
  const unreadable: string[] = [];
  let found = 0;
  for (const row of rows) {
    const key = povodiKey({ source: portal.code, id: row.id });
    if (!registered.has(key)) {
      if (!ignored.has(key)) unregistered.push(`${row.river} – ${row.name} (${key})`);
      continue;
    }
    if (row.unreadable !== null) {
      unreadable.push(row.unreadable);
      continue;
    }
    found += 1;
    const reading = readingOf(row);
    if (reading) gauges[key] = reading;
  }
  if (found < MIN_SHARE_OF_STATIONS * registered.size) {
    const example = unreadable.length > 0 ? `; not readable: ${unreadable[0]}` : "";
    return {
      ok: false,
      reason: `only ${found} of ${registered.size} registered gauges found${example}`,
    };
  }
  return { ok: true, gauges, unregistered, unreadable };
}

/** One gauge per line, in the order of their keys. */
function formatPovodiReadings({ gauges, ...head }: PovodiReadings): string {
  const lines = Object.keys(gauges)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${JSON.stringify(gauges[key])}`);
  return `${JSON.stringify(head).slice(0, -1)},"gauges":{\n${lines.join(",\n")}\n}}\n`;
}

export type RunPovodiResult =
  /** The file is written. `problem` names the Povodí that failed, one per line. */
  | { status: "collected"; message: string; problem: string | null }
  /** Every Povodí was already read this Prague day; no request was made. */
  | { status: "already-collected" }
  /** No Povodí could be read; the file is untouched. */
  | { status: "failed"; reason: string };

export interface RunPovodiOptions extends LoadingRetryOptions {
  dataDir: string;
  now?: Date;
  fetcher?: PageFetcher;
  /** Read from registry/povodi-gauges.json when not given. */
  registry?: PovodiRegistry;
  /** Runs on the owner's computer; only the commit message differs. */
  local?: boolean;
  log?: (line: string) => void;
}

export async function runPovodi(options: RunPovodiOptions): Promise<RunPovodiResult> {
  const { dataDir, now = new Date(), local = false, log = console.log } = options;
  const previous = await readPovodiReadings(dataDir, log);
  const due = POVODI_PORTALS.filter(({ code }) => {
    const last = previous?.sources[code];
    return !last || pragueDate(new Date(last)) !== pragueDate(now);
  });
  if (due.length === 0) return { status: "already-collected" };

  const registry = options.registry ?? (await loadPovodiRegistry());
  const fetching = { ...options, fetcher: options.fetcher ?? new PoliteClient() };
  const outcomes = await Promise.all(
    due.map((portal) => collectPortal(portal, registry, fetching)),
  );

  const sources = { ...previous?.sources };
  const gauges = { ...previous?.gauges };
  const problems: string[] = [];
  for (const [i, portal] of due.entries()) {
    const outcome = outcomes[i]!;
    if (!outcome.ok) {
      problems.push(`${portal.name}: ${outcome.reason}`);
      continue;
    }
    sources[portal.code] = now.toISOString();
    Object.assign(gauges, outcome.gauges);
    if (outcome.unregistered.length > 0) {
      log(`  ${portal.name}, not in the registry: ${outcome.unregistered.join(", ")}`);
    }
    if (outcome.unreadable.length > 0) {
      log(`  ${portal.name}, not readable, last values kept: ${outcome.unreadable.join("; ")}`);
    }
  }
  if (problems.length === due.length) return { status: "failed", reason: problems.join("; ") };

  // A gauge taken out of the registry leaves the file too.
  const used = new Set([...registry.pairs, ...registry.gauges].map(povodiKey));
  for (const key of Object.keys(gauges)) if (!used.has(key)) delete gauges[key];

  const path = join(dataDir, POVODI_FILE);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, formatPovodiReadings({ schemaVersion: 1, sources, gauges }));
  const count = Object.keys(gauges).length;
  log(`stored ${path}: ${count} of ${used.size} gauges`);
  return {
    status: "collected",
    message: `data: ${local ? "local " : ""}Povodí rivers ${pragueDate(now)} (${count} of ${used.size} gauges)`,
    problem: problems.length > 0 ? problems.join("\n") : null,
  };
}
