/**
 * The daily scrape (tasks 5.2, 5.3).
 *
 *   pnpm scrape [--data-dir data] [--raw-dir raw-pages]
 *
 * Writes into the data-branch checkout: snapshots/YYYY/YYYY-MM-DD.json when the run succeeds,
 * and status/last-run.json always. Writes every response to the raw-page archive. Exits with 1
 * when no snapshot could be stored, so the workflow run fails and the owner is emailed.
 *
 * pnpm scrape:local (local.ts) runs the same scrape from the owner's computer.
 */
import { appendFile } from "node:fs/promises";
import { writeArchive } from "./archive.ts";
import { collect } from "./collect.ts";
import { PoliteClient } from "./http.ts";
import {
  commitMessage,
  lastRun,
  loadRegistry,
  readSnapshot,
  writeLastRun,
  writeSnapshot,
} from "./output.ts";
import { SOURCES, localSources, type SourceCode } from "./sources.ts";
import { pragueDate } from "../shared/snapshot.ts";

export interface ScrapeOptions {
  dataDir: string;
  rawDir: string;
  /** Runs on the owner's computer, so sources paused only for GitHub are collected too. */
  local?: boolean;
}

/** Runs one scrape and writes its files. `ok` is false when no snapshot could be stored. */
export async function scrape({
  dataDir,
  rawDir,
  local = false,
}: ScrapeOptions): Promise<{ ok: boolean; message: string }> {
  const now = new Date();
  const { registry, overrides } = await loadRegistry();
  const sources = local ? localSources(await collectedOn(dataDir, pragueDate(now))) : SOURCES;
  const result = await collect({ fetcher: new PoliteClient(), registry, overrides, now, sources });

  await writeArchive(rawDir, now, result.recorded);
  const status = lastRun(result, now);
  await writeLastRun(dataDir, status);
  const stored = result.ok ? await writeSnapshot(dataDir, result.snapshot) : null;
  if (stored) console.log(`stored ${stored.path}`);

  const message = commitMessage(status, local);
  console.log(message);
  for (const [code, reason] of Object.entries(status.sourceReasons)) {
    if (reason) console.log(`  ${code}: ${reason}`);
  }
  for (const warning of status.warnings) console.log(`  warning: ${warning}`);
  if (stored?.kept.length) {
    console.log(`  kept from an earlier run of the day: ${stored.kept.join(", ")}`);
  }
  if (!result.ok) console.error(`No snapshot stored: ${result.reason}`);
  return { ok: result.ok, message };
}

async function collectedOn(dataDir: string, date: string): Promise<SourceCode[]> {
  const snapshot = await readSnapshot(dataDir, date);
  return SOURCES.map((s) => s.code).filter((code) => snapshot?.sources[code] === "ok");
}

async function main() {
  const arg = (flag: string, fallback: string) => {
    const i = process.argv.indexOf(flag);
    return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
  };
  const { ok, message } = await scrape({
    dataDir: arg("--data-dir", "data"),
    rawDir: arg("--raw-dir", "raw-pages"),
  });
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `message=${message}\n`);
  }
  if (!ok) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("/scrape.ts")) await main();
