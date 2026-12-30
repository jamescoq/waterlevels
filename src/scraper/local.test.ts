import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localScrape, type LocalScrapeOptions } from "./local.ts";

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: "pipe" }).trim();

let origin: string;
let root: string;
const identity = (dir: string) => {
  git(dir, "config", "user.name", "Test");
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "config", "commit.gpgsign", "false");
};

/** Commits a file straight to origin's data branch, as a GitHub run would. */
function pushFromGitHub(file: string) {
  const clone = mkdtempSync(join(tmpdir(), "stavvody-github-"));
  git(clone, "clone", "-q", "-b", "data", origin, ".");
  identity(clone);
  writeFileSync(join(clone, file), "github\n");
  git(clone, "add", "-A");
  git(clone, "commit", "-qm", "data: snapshot");
  git(clone, "push", "-q", "origin", "data");
}

beforeEach(() => {
  origin = mkdtempSync(join(tmpdir(), "stavvody-origin-"));
  git(origin, "init", "-q", "--bare", "-b", "main");
  root = mkdtempSync(join(tmpdir(), "stavvody-root-"));
  git(root, "init", "-q", "-b", "data");
  identity(root);
  git(root, "remote", "add", "origin", origin);
  git(root, "commit", "-q", "--allow-empty", "-m", "start");
  git(root, "push", "-q", "origin", "data");
  git(root, "checkout", "-q", "-b", "main");
});

const deploy = vi.fn();
const run = (over: Partial<LocalScrapeOptions> = {}) => {
  deploy.mockReset();
  return localScrape({
    root,
    deploy,
    log: () => {},
    scrape: async (dataDir) => {
      writeFileSync(join(dataDir, "snapshot.json"), `${Math.random()}\n`);
      return { ok: true, message: "data: local snapshot" };
    },
    rivers: async () => ({ status: "already-collected" }),
    povodi: async () => ({ status: "already-collected" }),
    ...over,
  });
};
const published = () => git(origin, "log", "--format=%s", "data").split("\n");
const dataStatus = () => git(join(root, "data"), "status", "--porcelain");

describe("localScrape (water-data-collection spec, Run from the owner's computer)", () => {
  it("creates data/, pushes the snapshot and starts the deploy, again and again", async () => {
    await run();
    expect(published()).toEqual(["data: local snapshot", "start"]);
    expect(deploy).toHaveBeenCalledOnce();
    pushFromGitHub("other.json");
    await run();
    expect(published()[0]).toBe("data: local snapshot");
    expect(published()[1]).toBe("data: snapshot");
    expect(existsSync(join(root, "data/other.json"))).toBe(true);
    expect(git(root, "branch", "--show-current")).toBe("main");
  });

  it("creates data/ again after it was deleted", async () => {
    await run();
    rmSync(join(root, "data"), { recursive: true });
    await run();
    expect(published()).toHaveLength(3);
  });

  it("publishes nothing on a dry run", async () => {
    await run({ dryRun: true });
    expect(published()).toEqual(["start"]);
    expect(deploy).not.toHaveBeenCalled();
    expect(dataStatus()).toBe("");
    expect(existsSync(join(root, "data/snapshot.json"))).toBe(false);
  });

  it("publishes nothing and leaves data/ clean when no snapshot was stored", async () => {
    const scrape = async (dataDir: string) => {
      writeFileSync(join(dataDir, "last-run.json"), "failed\n");
      return { ok: false, message: "data: failed run" };
    };
    await expect(run({ scrape })).rejects.toThrow(/stored no snapshot/);
    expect(published()).toEqual(["start"]);
    expect(deploy).not.toHaveBeenCalled();
    expect(dataStatus()).toBe("");
  });

  it("can simply be run again when a GitHub run pushed meanwhile", async () => {
    const scrape = async (dataDir: string) => {
      writeFileSync(join(dataDir, "snapshot.json"), "local\n");
      pushFromGitHub("snapshot.json");
      return { ok: true, message: "data: local snapshot" };
    };
    await expect(run({ scrape })).rejects.toThrow(/could not be pushed/);
    expect(deploy).not.toHaveBeenCalled();
    await run();
    expect(published()).toEqual(["data: local snapshot", "data: snapshot", "start"]);
  });

  it("says how to start the deploy when that fails", async () => {
    const broken = () => {
      throw new Error("gh not found");
    };
    await expect(run({ deploy: broken })).rejects.toThrow(/gh workflow run deploy\.yml --ref main/);
    expect(published()[0]).toBe("data: local snapshot");
  });

  it("refuses a data/ folder that is not its own checkout, or has local changes", async () => {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, "data/mine.txt"), "keep\n");
    await expect(run()).rejects.toThrow(/not a checkout of the data branch/);
    expect(existsSync(join(root, "data/mine.txt"))).toBe(true);

    rmSync(join(root, "data"), { recursive: true });
    await run();
    writeFileSync(join(root, "data/mine.txt"), "keep\n");
    await expect(run()).rejects.toThrow(/uncommitted changes/);
    expect(existsSync(join(root, "data/mine.txt"))).toBe(true);
  });
});

/** Writes the river file as `pnpm rivers` does. */
const collectRivers = async (dataDir: string) => {
  mkdirSync(join(dataDir, "rivers"), { recursive: true });
  writeFileSync(join(dataDir, "rivers/latest.json"), `${Math.random()}\n`);
  return { status: "collected" as const, message: "data: local rivers" };
};

describe("localScrape (river-data-collection spec, Collected with the reservoir run)", () => {
  it("publishes the reservoirs first, then the rivers, with a deploy after each", async () => {
    const steps: string[] = [];
    const log = (line: string) => steps.push(line);
    deploy.mockReset();
    await localScrape({
      root,
      log,
      scrape: async (dataDir) => {
        writeFileSync(join(dataDir, "snapshot.json"), "1\n");
        return { ok: true, message: "data: local snapshot" };
      },
      rivers: async (dataDir) => {
        // The reservoirs are already public while the rivers are being collected.
        steps.push(`rivers start: ${published()[0]}`);
        return collectRivers(dataDir);
      },
      povodi: async () => ({ status: "already-collected" }),
      deploy: () => steps.push(`deploy: ${published()[0]}`),
    });
    expect(steps).toEqual([
      "Pushed the snapshot to the data branch.",
      "deploy: data: local snapshot",
      "Started the deploy; the site updates in a minute or two.",
      "rivers start: data: local snapshot",
      "Pushed the river data.",
      "deploy: data: local rivers",
      "Started the deploy for the river data.",
      "Povodí river gauges: already collected today.",
    ]);
    expect(published()).toEqual(["data: local rivers", "data: local snapshot", "start"]);
    expect(dataStatus()).toBe("");
  });

  it("keeps the reservoirs published when the river collection fails", async () => {
    const rivers = async (dataDir: string) => {
      mkdirSync(join(dataDir, "rivers"), { recursive: true });
      writeFileSync(join(dataDir, "rivers/half.json"), "x\n");
      return { status: "failed" as const, reason: "only 300 of 547 gauges gave a value" };
    };
    await expect(run({ rivers })).rejects.toThrow(
      /The river collection failed: only 300 of 547 gauges gave a value/,
    );
    expect(published()).toEqual(["data: local snapshot", "start"]);
    expect(deploy).toHaveBeenCalledOnce();
    expect(dataStatus()).toBe("");
    expect(existsSync(join(root, "data/rivers/half.json"))).toBe(false);
  });

  it("keeps the reservoirs published when the river collection throws", async () => {
    const rivers = async () => {
      throw new Error("registry/rivers.json is missing");
    };
    await expect(run({ rivers })).rejects.toThrow(/rivers\.json is missing/);
    expect(published()).toEqual(["data: local snapshot", "start"]);
    expect(dataStatus()).toBe("");
  });

  it("still publishes the rivers when the reservoir scrape stored no snapshot", async () => {
    const scrape = async (dataDir: string) => {
      writeFileSync(join(dataDir, "last-run.json"), "failed\n");
      return { ok: false, message: "data: failed run" };
    };
    await expect(run({ scrape, rivers: collectRivers })).rejects.toThrow(/stored no snapshot/);
    expect(published()).toEqual(["data: local rivers", "start"]);
    expect(deploy).toHaveBeenCalledOnce();
    expect(existsSync(join(root, "data/last-run.json"))).toBe(false);
  });

  it("still publishes the rivers when a GitHub run pushed during the reservoir scrape", async () => {
    const scrape = async (dataDir: string) => {
      writeFileSync(join(dataDir, "snapshot.json"), "local\n");
      pushFromGitHub("snapshot.json");
      return { ok: true, message: "data: local snapshot" };
    };
    await expect(run({ scrape, rivers: collectRivers })).rejects.toThrow(/could not be pushed/);
    expect(published()).toEqual(["data: local rivers", "data: snapshot", "start"]);
  });

  it("names both halves when both fail", async () => {
    const scrape = async () => ({ ok: false, message: "data: failed run" });
    const rivers = async () => ({ status: "failed" as const, reason: "robots.txt unreachable" });
    const error: Error = await run({ scrape, rivers }).then(
      () => new Error("did not fail"),
      (err: Error) => err,
    );
    expect(error.message).toMatch(/stored no snapshot/);
    expect(error.message).toMatch(/The river collection failed: robots\.txt unreachable/);
    expect(published()).toEqual(["start"]);
  });

  it("adds no commit and no second deploy when the rivers were already collected", async () => {
    const lines: string[] = [];
    await run({ log: (line) => lines.push(line) });
    expect(published()).toEqual(["data: local snapshot", "start"]);
    expect(deploy).toHaveBeenCalledOnce();
    expect(lines).toContain("Rivers: already collected today.");
  });

  it("collects both halves and publishes nothing on a dry run", async () => {
    const lines: string[] = [];
    await run({ dryRun: true, rivers: collectRivers, log: (line) => lines.push(line) });
    expect(published()).toEqual(["start"]);
    expect(deploy).not.toHaveBeenCalled();
    expect(dataStatus()).toBe("");
    expect(lines.join("\n")).toMatch(/snapshot\.json/);
    expect(lines.join("\n")).toMatch(/rivers\/latest\.json/);
    expect(lines.at(-1)).toBe("Dry run: nothing was published.");
  });

  it("says how to start the deploy when the one for the rivers fails", async () => {
    let calls = 0;
    const flaky = () => {
      calls += 1;
      if (calls === 2) throw new Error("gh not found");
    };
    await expect(run({ rivers: collectRivers, deploy: flaky })).rejects.toThrow(
      /river data is on the data branch.*gh workflow run deploy\.yml --ref main/s,
    );
    expect(published()[0]).toBe("data: local rivers");
  });
});

/** Writes the file of the Povodí's gauges. */
const collectPovodi = async (dataDir: string) => {
  mkdirSync(join(dataDir, "rivers"), { recursive: true });
  writeFileSync(join(dataDir, "rivers/povodi.json"), `${Math.random()}\n`);
  return {
    status: "collected" as const,
    message: "data: local Povodí rivers",
    problem: null as string | null,
  };
};

describe("localScrape (river-data-collection spec, Daily collection from the Povodí)", () => {
  it("publishes the Povodí's gauges last, with a deploy of their own", async () => {
    await run({ rivers: collectRivers, povodi: collectPovodi });
    expect(published()).toEqual([
      "data: local Povodí rivers",
      "data: local rivers",
      "data: local snapshot",
      "start",
    ]);
    expect(deploy).toHaveBeenCalledTimes(3);
  });

  it("publishes the Povodí that answered and then names the one that did not", async () => {
    const povodi = async (dataDir: string) => ({
      ...(await collectPovodi(dataDir)),
      problem: "Povodí Ohře: HTTP 503",
    });
    await expect(run({ povodi })).rejects.toThrow(/Povodí Ohře: HTTP 503/);
    expect(published()[0]).toBe("data: local Povodí rivers");
    expect(deploy).toHaveBeenCalledTimes(2);
  });

  it("names the Povodí that failed also when the deploy does not start", async () => {
    const povodi = async (dataDir: string) => ({
      ...(await collectPovodi(dataDir)),
      problem: "Povodí Ohře: HTTP 503",
    });
    const error = await run({
      povodi,
      deploy: () => {
        throw new Error("gh is not signed in");
      },
    }).catch(String);
    expect(error).toMatch(/Povodí river data is on the data branch, but the deploy did not start/);
    expect(error).toMatch(/Povodí Ohře: HTTP 503/);
  });

  it("collects from the Povodí also when ČHMÚ fails, and the other way round", async () => {
    const failed = async () => ({ status: "failed" as const, reason: "no answer" });
    await expect(run({ rivers: failed, povodi: collectPovodi })).rejects.toThrow(
      /The river collection failed: no answer/,
    );
    expect(published()[0]).toBe("data: local Povodí rivers");
    await expect(run({ rivers: collectRivers, povodi: failed })).rejects.toThrow(
      /The collection from the Povodí failed: no answer/,
    );
    expect(published()[0]).toBe("data: local rivers");
    expect(dataStatus()).toBe("");
  });
});
