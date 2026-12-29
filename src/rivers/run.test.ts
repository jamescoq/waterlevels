import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { READINGS_FILE, readReadings, runRivers } from "./run.ts";
import { RiverReadingsSchema } from "../shared/rivers.ts";
import { fakeChmi, fakeRegistry } from "../../test/river-fakes.ts";

let dataDir: string;
beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "rivers-"));
});
afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

const registry = fakeRegistry(20);
const stored = async () => readFile(join(dataDir, READINGS_FILE), "utf8");

describe("runRivers", () => {
  it("stores the collection and describes it for the commit", async () => {
    const result = await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-29T08:30:00Z"),
      fetcher: fakeChmi("2026-12-29T08:10:00Z"),
    });
    expect(result).toEqual({
      status: "collected",
      message: "data: rivers 2026-12-29 (20 of 20 gauges)",
    });
    const file = RiverReadingsSchema.parse(JSON.parse(await stored()));
    expect(Object.keys(file.gauges)).toHaveLength(20);
    expect(file.collectedAt).toBe("2026-12-29T08:30:00.000Z");
  });

  it("writes one gauge per line", async () => {
    await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-29T08:30:00Z"),
      fetcher: fakeChmi("2026-12-29T08:10:00Z"),
    });
    const lines = (await stored()).trimEnd().split("\n");
    expect(lines.filter((line) => line.startsWith('"0000'))).toHaveLength(20);
  });

  it("marks a run from the owner's computer and counts kept gauges", async () => {
    await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-28T08:30:00Z"),
      fetcher: fakeChmi("2026-12-28T08:10:00Z"),
    });
    // The next day three gauge files are missing.
    const base = fakeChmi("2026-12-29T08:10:00Z");
    let n = 0;
    const result = await runRivers({
      dataDir,
      registry,
      local: true,
      now: new Date("2026-12-29T08:30:00Z"),
      fetcher: {
        async get(url) {
          const answer = await base.get(url);
          if (!url.includes("/now/data/") || ++n > 3) return answer;
          return { ...answer, status: 404, body: "" };
        },
      },
    });
    expect(result).toEqual({
      status: "collected",
      message: "data: local rivers 2026-12-29 (17 of 20 gauges, 3 kept)",
    });
  });

  it("leaves the stored file untouched when the collection fails", async () => {
    await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-28T08:30:00Z"),
      fetcher: fakeChmi("2026-12-28T08:10:00Z"),
    });
    const before = await stored();
    const result = await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-29T08:30:00Z"),
      fetcher: fakeChmi("2026-12-29T08:10:00Z", true),
    });
    expect(result.status).toBe("failed");
    expect(result.status === "failed" ? result.reason : "").toMatch(/in a row/);
    expect(await stored()).toBe(before);
  });

  it("writes no file when the first collection ever fails", async () => {
    const result = await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-29T08:30:00Z"),
      fetcher: fakeChmi("2026-12-29T08:10:00Z", true),
    });
    expect(result.status).toBe("failed");
    expect(await readReadings(dataDir)).toBeNull();
  });

  it("makes no request when the rivers were already collected that Prague day", async () => {
    await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-29T08:30:00Z"),
      fetcher: fakeChmi("2026-12-29T08:10:00Z"),
    });
    const before = await stored();
    const second = fakeChmi("2026-12-29T14:00:00Z");
    const result = await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-29T14:10:00Z"),
      fetcher: second,
    });
    expect(result).toEqual({ status: "already-collected" });
    expect(second.urls).toEqual([]);
    expect(await stored()).toBe(before);
  });

  it("collects again after Prague midnight, also within the same UTC day", async () => {
    // 23:30 Prague time on the 28th, then 00:30 Prague time on the 29th.
    await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-28T22:30:00Z"),
      fetcher: fakeChmi("2026-12-28T22:10:00Z"),
    });
    const result = await runRivers({
      dataDir,
      registry,
      now: new Date("2026-12-28T23:30:00Z"),
      fetcher: fakeChmi("2026-12-28T23:10:00Z"),
    });
    expect(result).toMatchObject({ status: "collected" });
    expect(result.status === "collected" ? result.message : "").toContain("2026-12-29");
  });
});

describe("readReadings", () => {
  it("gives null for a file that is not JSON, so the site still builds", async () => {
    await mkdir(join(dataDir, "rivers"), { recursive: true });
    await writeFile(join(dataDir, READINGS_FILE), "<<<<<<< HEAD\n{}\n");
    expect(await readReadings(dataDir)).toBeNull();
  });

  it("says why a stored file is not used", async () => {
    const reasons: string[] = [];
    await mkdir(join(dataDir, "rivers"), { recursive: true });
    await writeFile(join(dataDir, READINGS_FILE), "{ not json");
    await readReadings(dataDir, (reason) => reasons.push(reason));
    await writeFile(join(dataDir, READINGS_FILE), JSON.stringify({ schemaVersion: 99 }));
    await readReadings(dataDir, (reason) => reasons.push(reason));
    expect(reasons).toHaveLength(2);
    expect(reasons[0]).toContain("is not valid JSON");
    expect(reasons[1]).toContain("does not have the expected shape");
  });

  it("says nothing when there is no file yet", async () => {
    const reasons: string[] = [];
    expect(await readReadings(dataDir, (reason) => reasons.push(reason))).toBeNull();
    expect(reasons).toEqual([]);
  });
});
