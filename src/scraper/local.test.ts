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
