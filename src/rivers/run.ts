/**
 * The daily river collection as a command (river-data-collection spec).
 *
 *   pnpm rivers [--data-dir data]
 *
 * Reads registry/rivers.json and, in the data-branch checkout, rivers/latest.json; collects the
 * gauges from ČHMÚ and replaces that file. Makes no request when the stored collection is from
 * the same Prague day, so a second run of the day never collects twice. The daily run is
 * pnpm scrape:local, which calls runRivers. Exits with 1 when the collection failed; the file
 * is then untouched.
 */
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { collectRivers } from "./collect.ts";
import type { PageFetcher } from "../scraper/collect.ts";
import { CHMI_MIN_GAP_MS } from "../scraper/config.ts";
import { PoliteClient } from "../scraper/http.ts";
import {
  PaddlingListSchema,
  RiverReadingsSchema,
  RiverRegistrySchema,
  type PaddlingList,
  type RiverReadings,
  type RiverRegistry,
} from "../shared/rivers.ts";
import { pragueDate } from "../shared/snapshot.ts";

export const RIVER_REGISTRY_FILE = "registry/rivers.json";
export const PADDLING_FILE = "registry/paddling-rivers.json";
/** Relative to the data-branch checkout. */
export const READINGS_FILE = "rivers/latest.json";

export type RunRiversResult =
  /** The file is written; `message` is the commit message. */
  | { status: "collected"; message: string }
  /** The stored collection is from the same Prague day; no request was made. */
  | { status: "already-collected" }
  /** The file is untouched. */
  | { status: "failed"; reason: string };

export interface RunRiversOptions {
  dataDir: string;
  now?: Date;
  fetcher?: PageFetcher;
  /** Read from registry/rivers.json when not given. */
  registry?: RiverRegistry;
  /** Runs on the owner's computer; only the commit message differs. */
  local?: boolean;
  log?: (line: string) => void;
}

export async function loadRiverRegistry(): Promise<RiverRegistry> {
  return RiverRegistrySchema.parse(JSON.parse(await readFile(RIVER_REGISTRY_FILE, "utf8")));
}

export async function loadPaddling(): Promise<PaddlingList> {
  return PaddlingListSchema.parse(JSON.parse(await readFile(PADDLING_FILE, "utf8")));
}

/**
 * The stored rivers/latest.json, or null when there is none or it cannot be used. A broken file
 * must not stop the reservoirs' build (river-data-collection spec, "River failure is
 * contained"): `warn` is told why it is ignored.
 */
export async function readReadings(
  dataDir: string,
  warn: (reason: string) => void = () => {},
): Promise<RiverReadings | null> {
  const path = join(dataDir, READINGS_FILE);
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch {
    return null;
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    warn(`${path} is not valid JSON; the river readings are ignored.`);
    return null;
  }
  const parsed = RiverReadingsSchema.safeParse(json);
  if (!parsed.success) {
    warn(`${path} does not have the expected shape; the river readings are ignored.`);
    return null;
  }
  return parsed.data;
}

/** One gauge per line, in the order of their numbers. */
export function formatReadings(readings: RiverReadings): string {
  const { gauges, ...head } = readings;
  const lines = Object.keys(gauges)
    .sort()
    .map((id) => `${JSON.stringify(id)}:${JSON.stringify(gauges[id])}`);
  return `${JSON.stringify(head).slice(0, -1)},"gauges":{\n${lines.join(",\n")}\n}}\n`;
}

export async function runRivers(options: RunRiversOptions): Promise<RunRiversResult> {
  const { dataDir, now = new Date(), local = false, log = console.log } = options;
  const previous = await readReadings(dataDir);
  if (previous && pragueDate(new Date(previous.collectedAt)) === pragueDate(now)) {
    return { status: "already-collected" };
  }

  const registry = options.registry ?? (await loadRiverRegistry());
  const fetcher = options.fetcher ?? new PoliteClient({ minGapMs: CHMI_MIN_GAP_MS });
  const result = await collectRivers({ fetcher, registry, previous, now });
  if (!result.ok) return { status: "failed", reason: result.reason };

  const { readings } = result;
  const path = join(dataDir, READINGS_FILE);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, formatReadings(readings));

  const total = registry.gauges.length;
  const fresh = Object.keys(readings.gauges).length - readings.kept.length;
  log(`stored ${path}: ${fresh} of ${total} gauges, ${result.requests} requests`);
  if (readings.kept.length > 0) {
    log(`  kept from the previous collection: ${readings.kept.join(", ")}`);
  }
  if (readings.unregistered.length > 0) {
    log(
      `  in ČHMÚ's list but not in the registry (pnpm rivers:registry adds them): ${readings.unregistered.join(", ")}`,
    );
  }
  for (const warning of result.warnings) log(`  warning: ${warning}`);

  const kept = readings.kept.length > 0 ? `, ${readings.kept.length} kept` : "";
  return {
    status: "collected",
    message: `data: ${local ? "local " : ""}rivers ${pragueDate(now)} (${fresh} of ${total} gauges${kept})`,
  };
}

async function main() {
  const i = process.argv.indexOf("--data-dir");
  const dataDir = i >= 0 ? (process.argv[i + 1] ?? "data") : "data";
  const result = await runRivers({ dataDir });
  if (result.status === "already-collected") {
    console.log("Rivers: already collected today; no request was made.");
    return;
  }
  if (result.status === "failed") {
    console.error(`No river data stored: ${result.reason}`);
    process.exitCode = 1;
    return;
  }
  console.log(result.message);
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `message=${result.message}\n`);
  }
}

if (process.argv[1]?.endsWith("/rivers/run.ts")) await main();
