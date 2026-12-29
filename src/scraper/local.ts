/**
 * The scrape from the owner's computer, for days when a portal does not answer GitHub's runners.
 *
 *   pnpm scrape:local [--dry-run]
 *
 * Checks out the data branch into data/ (git-ignored), runs the scrape, pushes the snapshot to
 * the data branch and starts the deploy workflow. The raw pages stay in raw-pages/<time>/.
 * Then it collects the river gauges from ČHMÚ (about 5 minutes), pushes them and starts the
 * deploy again; a day's second run skips that half. Each half publishes on its own.
 * With --dry-run it runs both, shows what would change and discards it.
 */
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { scrape } from "./scrape.ts";
import { runRivers, type RunRiversResult } from "../rivers/run.ts";

export interface LocalScrapeOptions {
  /** The repository checkout the command runs in. */
  root: string;
  dryRun?: boolean;
  /** Runs the scrape and writes into `dataDir`. */
  scrape: (dataDir: string) => Promise<{ ok: boolean; message: string }>;
  /** Collects the river gauges into `dataDir`; runs after the reservoirs are published. */
  rivers: (dataDir: string) => Promise<RunRiversResult>;
  /** Starts the deploy workflow; throws when it cannot. */
  deploy: () => void;
  log?: (line: string) => void;
}

/** A problem the owner can act on; printed without a stack trace. */
export class LocalScrapeError extends Error {}

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["inherit", "pipe", "pipe"],
  }).trim();

const gitSucceeds = (cwd: string, ...args: string[]) => {
  try {
    git(cwd, ...args);
    return true;
  } catch {
    return false;
  }
};

export async function localScrape(options: LocalScrapeOptions): Promise<void> {
  const { root, dryRun = false, log = console.log } = options;
  const dataDir = join(root, "data");
  prepareDataCheckout(root, dataDir);

  // The halves are independent: each publishes on its own, and one failing does not stop the
  // other. The reservoirs go first, so they are public while the rivers are still collected.
  const failures: unknown[] = [];
  for (const half of [reservoirHalf, riverHalf]) {
    try {
      await half(options, dataDir, log);
    } catch (err) {
      failures.push(err);
    }
  }
  if (dryRun) log("Dry run: nothing was published.");

  const unexpected = failures.find((err) => !(err instanceof LocalScrapeError));
  if (unexpected !== undefined) throw unexpected;
  if (failures.length > 0) {
    throw new LocalScrapeError(failures.map((err) => (err as Error).message).join("\n"));
  }
}

type Log = (line: string) => void;

/** Puts the checkout back to `start`; it was clean there, so only this run's files go. */
function discardTo(dataDir: string, start: string) {
  git(dataDir, "reset", "--hard", start);
  git(dataDir, "clean", "-fd");
}

async function reservoirHalf(options: LocalScrapeOptions, dataDir: string, log: Log) {
  const start = git(dataDir, "rev-parse", "HEAD");
  const discard = () => discardTo(dataDir, start);

  let result;
  try {
    result = await options.scrape(dataDir);
  } catch (err) {
    discard();
    throw err;
  }
  if (!result.ok) {
    discard();
    throw new LocalScrapeError("The scrape stored no snapshot, so nothing was published.");
  }

  git(dataDir, "add", "-A");
  if (options.dryRun) {
    log(git(dataDir, "diff", "--cached", "--stat"));
    discard();
    return;
  }
  try {
    git(dataDir, "commit", "-m", result.message);
    git(dataDir, "push", "origin", "HEAD:data");
  } catch (err) {
    discard();
    const detail = (err as { stderr?: string }).stderr?.trim() || String(err);
    throw new LocalScrapeError(
      `The snapshot could not be pushed, so nothing was published. If a GitHub scrape finished meanwhile, run the command again.\n${detail}`,
    );
  }
  log("Pushed the snapshot to the data branch.");

  try {
    options.deploy();
  } catch (err) {
    throw new LocalScrapeError(
      `The snapshot is on the data branch, but the deploy did not start. Start it with: gh workflow run deploy.yml --ref main\n${String(err)}`,
    );
  }
  log("Started the deploy; the site updates in a minute or two.");
}

/** The river gauges (river-data-collection spec, "Collected with the reservoir run"). */
async function riverHalf(options: LocalScrapeOptions, dataDir: string, log: Log) {
  // A GitHub run may have pushed while the reservoirs were scraped; start from its commit.
  if (gitSucceeds(dataDir, "fetch", "origin", "data")) {
    gitSucceeds(dataDir, "merge", "--ff-only", "origin/data");
  }
  const start = git(dataDir, "rev-parse", "HEAD");
  const discard = () => discardTo(dataDir, start);

  let result;
  try {
    result = await options.rivers(dataDir);
  } catch (err) {
    discard();
    throw err;
  }
  if (result.status === "already-collected") {
    log("Rivers: already collected today.");
    return;
  }
  if (result.status === "failed") {
    discard();
    throw new LocalScrapeError(
      `The river collection failed: ${result.reason}. The stored river data are unchanged.`,
    );
  }

  git(dataDir, "add", "-A");
  if (options.dryRun) {
    log(git(dataDir, "diff", "--cached", "--stat"));
    discard();
    return;
  }
  try {
    git(dataDir, "commit", "-m", result.message);
    git(dataDir, "push", "origin", "HEAD:data");
  } catch (err) {
    discard();
    const detail = (err as { stderr?: string }).stderr?.trim() || String(err);
    throw new LocalScrapeError(
      `The river data could not be pushed, so they were not published. GitHub's backup run collects them later today.\n${detail}`,
    );
  }
  log("Pushed the river data.");

  try {
    options.deploy();
  } catch (err) {
    throw new LocalScrapeError(
      `The river data is on the data branch, but the deploy did not start. Start it with: gh workflow run deploy.yml --ref main\n${String(err)}`,
    );
  }
  log("Started the deploy for the river data.");
}

/** Makes data/ a clean checkout of the newest data branch, creating it on the first run. */
function prepareDataCheckout(root: string, dataDir: string) {
  if (!existsSync(dataDir)) {
    git(root, "fetch", "origin", "data");
    // Detached, so the checkout never blocks another worktree; -f replaces a deleted data/.
    git(root, "worktree", "add", "-f", "--detach", dataDir, "origin/data");
    return;
  }
  // Inside a plain folder git would answer for the surrounding repository.
  const top = gitSucceeds(dataDir, "rev-parse", "--show-toplevel")
    ? git(dataDir, "rev-parse", "--show-toplevel")
    : null;
  if (top === null || realpathSync(top) !== realpathSync(dataDir)) {
    throw new LocalScrapeError(
      `${dataDir} exists but is not a checkout of the data branch. Move it away and run the command again.`,
    );
  }
  if (git(dataDir, "status", "--porcelain") !== "") {
    throw new LocalScrapeError(`${dataDir} has uncommitted changes. Commit or discard them first.`);
  }
  git(dataDir, "fetch", "origin", "data");
  if (!gitSucceeds(dataDir, "merge-base", "--is-ancestor", "HEAD", "origin/data")) {
    throw new LocalScrapeError(`${dataDir} has commits that are not on the data branch.`);
  }
  git(dataDir, "merge", "--ff-only", "origin/data");
}

async function main() {
  const unknown = process.argv.slice(2).filter((a) => a !== "--dry-run");
  if (unknown.length > 0) {
    console.error("usage: pnpm scrape:local [--dry-run]");
    process.exitCode = 2;
    return;
  }
  const time = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
  try {
    await localScrape({
      root: process.cwd(),
      dryRun: process.argv.includes("--dry-run"),
      scrape: (dataDir) => scrape({ dataDir, rawDir: join("raw-pages", time), local: true }),
      rivers: (dataDir) => runRivers({ dataDir, local: true }),
      deploy: () =>
        execFileSync("gh", ["workflow", "run", "deploy.yml", "--ref", "main"], {
          stdio: "inherit",
        }),
    });
  } catch (err) {
    if (!(err instanceof LocalScrapeError)) throw err;
    console.error(err.message);
    process.exitCode = 1;
  }
}

if (process.argv[1]?.endsWith("/local.ts")) await main();
