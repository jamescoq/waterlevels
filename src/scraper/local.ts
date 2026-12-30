/**
 * The site's daily collection, run every morning on the owner's computer.
 *
 *   pnpm scrape:local [--dry-run]
 *
 * Checks out the data branch into data/ (git-ignored), runs the scrape, pushes the snapshot to
 * the data branch and starts the deploy workflow. The raw pages stay in raw-pages/<time>/.
 * Then it collects the river gauges from ČHMÚ (about 5 minutes), pushes them and starts the
 * deploy again, and does the same with the river gauges of the five Povodí (under a minute). A
 * day's second run skips what is already collected. Each part publishes on its own.
 * With --dry-run it runs all three, shows what would change and discards it.
 */
import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { scrape } from "./scrape.ts";
import { runPovodi, type RunPovodiResult } from "../rivers/povodi.ts";
import { runRivers, type RunRiversResult } from "../rivers/run.ts";

export interface LocalScrapeOptions {
  /** The repository checkout the command runs in. */
  root: string;
  dryRun?: boolean;
  /** Runs the scrape and writes into `dataDir`. */
  scrape: (dataDir: string) => Promise<{ ok: boolean; message: string }>;
  /** Collects the river gauges into `dataDir`; runs after the reservoirs are published. */
  rivers: (dataDir: string) => Promise<RunRiversResult>;
  /** Collects the river gauges of the Povodí into `dataDir`; runs last. */
  povodi: (dataDir: string) => Promise<RunPovodiResult>;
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

  // The parts are independent: each publishes on its own, and one failing does not stop the
  // others. The reservoirs go first, so they are public while the rivers are still collected.
  const failures: unknown[] = [];
  for (const part of [reservoirPart, riverPart, povodiPart]) {
    try {
      await part(options, dataDir, log);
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

async function reservoirPart(options: LocalScrapeOptions, dataDir: string, log: Log) {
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
      `The snapshot could not be pushed, so nothing was published. If the data branch changed meanwhile, run the command again.\n${detail}`,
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
const riverPart = (options: LocalScrapeOptions, dataDir: string, log: Log) =>
  publishRivers(options, dataDir, log, {
    collect: options.rivers,
    alreadyCollected: "Rivers: already collected today.",
    failed: (reason) =>
      `The river collection failed: ${reason}. The stored river data are unchanged.`,
    data: "river data",
  });

/** The Povodí's gauges (river-data-collection spec, "Daily collection from the Povodí"). */
const povodiPart = (options: LocalScrapeOptions, dataDir: string, log: Log) =>
  publishRivers(options, dataDir, log, {
    collect: options.povodi,
    alreadyCollected: "Povodí river gauges: already collected today.",
    failed: (reason) =>
      `The collection from the Povodí failed: ${reason}. Their stored river data are unchanged.`,
    data: "Povodí river data",
  });

async function publishRivers(
  options: LocalScrapeOptions,
  dataDir: string,
  log: Log,
  part: {
    collect: (dataDir: string) => Promise<RunRiversResult | RunPovodiResult>;
    alreadyCollected: string;
    failed: (reason: string) => string;
    /** What is published, for the messages. */
    data: string;
  },
) {
  // Another run may have pushed meanwhile; start from its commit.
  if (gitSucceeds(dataDir, "fetch", "origin", "data")) {
    gitSucceeds(dataDir, "merge", "--ff-only", "origin/data");
  }
  const start = git(dataDir, "rev-parse", "HEAD");
  const discard = () => discardTo(dataDir, start);

  let result;
  try {
    result = await part.collect(dataDir);
  } catch (err) {
    discard();
    throw err;
  }
  if (result.status === "already-collected") {
    log(part.alreadyCollected);
    return;
  }
  if (result.status === "failed") {
    discard();
    throw new LocalScrapeError(part.failed(result.reason));
  }

  // What was collected is published; what was not is still an error of the run.
  const problem = "problem" in result ? result.problem : null;
  const withProblem = (message: string) => (problem === null ? message : `${message}\n${problem}`);
  git(dataDir, "add", "-A");
  if (options.dryRun) {
    log(git(dataDir, "diff", "--cached", "--stat"));
    discard();
  } else {
    try {
      git(dataDir, "commit", "-m", result.message);
      git(dataDir, "push", "origin", "HEAD:data");
    } catch (err) {
      discard();
      const detail = (err as { stderr?: string }).stderr?.trim() || String(err);
      throw new LocalScrapeError(
        withProblem(
          `The ${part.data} could not be pushed, so they were not published. If the data branch changed meanwhile, run the command again.\n${detail}`,
        ),
      );
    }
    log(`Pushed the ${part.data}.`);

    try {
      options.deploy();
    } catch (err) {
      throw new LocalScrapeError(
        withProblem(
          `The ${part.data} is on the data branch, but the deploy did not start. Start it with: gh workflow run deploy.yml --ref main\n${String(err)}`,
        ),
      );
    }
    log(`Started the deploy for the ${part.data}.`);
  }
  if (problem !== null) throw new LocalScrapeError(problem);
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
      povodi: (dataDir) => runPovodi({ dataDir, local: true }),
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
