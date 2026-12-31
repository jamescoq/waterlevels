import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  POVODI_FILE,
  POVODI_PORTALS,
  fetchOverview,
  gaugePage,
  readPovodiReadings,
  runPovodi,
  type RunPovodiOptions,
} from "./povodi.ts";
import { parseRiverOverview } from "./povodi-page.ts";
import { PovodiReadingsSchema, type PovodiCode, type PovodiRegistry } from "../shared/povodi.ts";

const CODES = ["pla", "pvl", "pmo", "pod", "poh"] as const;
const page = (code: string) => readFileSync(`test/fixtures/${code}/rivers.html`, "utf8");
const LOADING = "<html><body>Prosím, čekejte, načítám data</body></html>";

/** Every station of the saved pages, as if all were gauges ČHMÚ does not have. */
const registry: PovodiRegistry = {
  schemaVersion: 1,
  builtAt: "2026-12-30T10:00:00.000Z",
  pairs: [],
  gauges: CODES.flatMap((source) =>
    parseRiverOverview(page(source)).map((row) => ({
      source,
      id: row.id,
      oid: row.oid,
      slug: `${source}-${row.id.toLowerCase()}`,
      river: row.river,
      name: row.name,
      lat: 50,
      lon: 15,
      place: "mze" as const,
      meanFlow: row.meanFlow,
      q355: row.q355,
      flood: null,
    })),
  ),
  ignored: [],
};

type Answer = { status?: number | null; body?: string };
/** The five portals; `answers` replaces the overview page of some, one answer per request. */
function portals(answers: Partial<Record<PovodiCode, Answer[]>> = {}, robots: Answer = {}) {
  const asked: string[] = [];
  const left = structuredClone(answers);
  return {
    asked,
    async get(url: string) {
      asked.push(url);
      const portal = POVODI_PORTALS.find((p) => new URL(p.baseUrl).host === new URL(url).host)!;
      const answer: Answer = url.endsWith("/robots.txt")
        ? { status: 404, body: "", ...robots }
        : (left[portal.code]?.shift() ?? { body: page(portal.code) });
      return {
        url,
        finalUrl: url,
        status: 200,
        body: "",
        error: answer.status === null ? "timeout" : null,
        attempts: 1,
        durationMs: 1,
        ...answer,
      };
    },
  };
}

let dataDir: string;
let lines: string[];
beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "povodi-"));
  lines = [];
});
afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});
const run = (over: Partial<RunPovodiOptions> = {}) =>
  runPovodi({
    dataDir,
    registry,
    now: new Date("2026-12-30T10:30:00Z"),
    fetcher: portals(),
    sleep: async () => {},
    log: (line) => lines.push(line),
    ...over,
  });
const stored = async () =>
  PovodiReadingsSchema.parse(JSON.parse(await readFile(join(dataDir, POVODI_FILE), "utf8")));

describe("runPovodi (river-data-collection spec, Daily collection from the Povodí)", () => {
  it("reads robots.txt and one page of each Povodí and stores the readings", async () => {
    const fetcher = portals();
    const result = await run({ fetcher });
    expect(fetcher.asked).toHaveLength(10);
    expect(fetcher.asked.filter((url) => url.endsWith("/Prehled.aspx"))).toHaveLength(5);
    expect(result).toMatchObject({ status: "collected", problem: null });
    const file = await stored();
    expect(Object.keys(file.sources).sort()).toEqual([...CODES].sort());
    expect(file.gauges["pvl-REAL"]).toEqual({
      measuredAt: "2026-12-30T10:00:00.000Z",
      flow: 1.76,
      level: 42,
    });
  });

  it("writes one gauge per line and describes the run for the commit", async () => {
    const result = await run({ local: true });
    const text = await readFile(join(dataDir, POVODI_FILE), "utf8");
    const count = Object.keys((await stored()).gauges).length;
    expect(text.split("\n").filter((line) => /^"(pla|pvl|pmo|pod|poh)-/.test(line))).toHaveLength(
      count,
    );
    expect(result).toMatchObject({
      message: `data: local Povodí rivers 2026-12-30 (${count} of 31 gauges)`,
    });
  });

  it("asks nobody twice on one day", async () => {
    await run();
    const fetcher = portals();
    expect(await run({ fetcher, now: new Date("2026-12-30T18:00:00Z") })).toEqual({
      status: "already-collected",
    });
    expect(fetcher.asked).toEqual([]);
  });

  it("asks again for a page that is still loading, and gives up after two more tries", async () => {
    const waits: number[] = [];
    const sleep = async (ms: number) => void waits.push(ms);
    const once = await run({ sleep, fetcher: portals({ poh: [{ body: LOADING }] }) });
    expect(once).toMatchObject({ status: "collected", problem: null });
    expect(waits).toEqual([30_000]);

    const loading = { body: LOADING };
    const never = await run({
      now: new Date("2026-12-31T10:30:00Z"),
      fetcher: portals({ poh: [loading, loading, loading] }),
    });
    expect(never).toMatchObject({ problem: expect.stringMatching(/Povodí Ohře.*načítám data/) });
  });

  it("keeps the last values of a Povodí that fails and stores the other four", async () => {
    await run();
    const before = await stored();
    const result = await run({
      now: new Date("2026-12-31T10:30:00Z"),
      fetcher: portals({ poh: [{ status: null }] }),
    });
    expect(result).toMatchObject({
      status: "collected",
      problem: expect.stringMatching(/^Povodí Ohře: .*timeout/),
    });
    const after = await stored();
    expect(after.sources.poh).toBe(before.sources.poh);
    expect(after.sources.pla).toBe("2026-12-31T10:30:00.000Z");
    const ohre = Object.keys(before.gauges).filter((key) => key.startsWith("poh-"));
    expect(ohre.length).toBeGreaterThan(0);
    for (const key of ohre) expect(after.gauges[key]).toEqual(before.gauges[key]);
  });

  it("asks on the same day only the Povodí that failed", async () => {
    await run({ fetcher: portals({ poh: [{ status: 503 }] }) });
    const fetcher = portals();
    expect(await run({ fetcher })).toMatchObject({ status: "collected", problem: null });
    expect(new Set(fetcher.asked.map((url) => new URL(url).host))).toEqual(new Set(["sap.poh.cz"]));
  });

  it("fails without touching the file when no Povodí answers", async () => {
    const down = Object.fromEntries(CODES.map((code) => [code, [{ status: 503 }]]));
    expect(await run({ fetcher: portals(down) })).toMatchObject({ status: "failed" });
    await expect(stored()).rejects.toThrow(/ENOENT/);
  });

  it("takes a changed table, or one with few of the gauges, as a failure", async () => {
    const changed = page("pvl").replace("Poznámka", "Jiný sloupec");
    const short = page("pla").replace(/Mereni\.aspx\?id=\d+/g, "Mereni.aspx?id=new");
    const result = await run({
      fetcher: portals({ pvl: [{ body: changed }], pla: [{ body: short }] }),
    });
    expect(result).toMatchObject({
      problem: expect.stringMatching(
        /Povodí Labe: only 0 of 8.*\n.*Povodí Vltavy: .*Jiný sloupec/s,
      ),
    });
    const { gauges } = await stored();
    expect(Object.keys(gauges).some((key) => /^(pla|pvl)-/.test(key))).toBe(false);
  });

  it("obeys robots.txt", async () => {
    const fetcher = portals({}, { status: 200, body: "User-agent: *\nDisallow: /" });
    expect(await run({ fetcher })).toMatchObject({
      status: "failed",
      reason: expect.stringMatching(/robots\.txt/),
    });
    expect(fetcher.asked).toHaveLength(5);
  });

  it("checks robots.txt also for other pages the caller is going to read", async () => {
    const fetcher = portals(
      {},
      { status: 200, body: "User-agent: *\nDisallow: /portal/SaP/cz/pc/Mereni.aspx" },
    );
    const pvl = POVODI_PORTALS.find((p) => p.code === "pvl")!;
    expect(await fetchOverview(pvl, { fetcher })).toMatchObject({ ok: true });
    expect(await fetchOverview(pvl, { fetcher }, ["Mereni.aspx"])).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/Mereni\.aspx is disallowed/),
    });
  });

  it("keeps the last reading of a gauge that shows a dash today", async () => {
    await run();
    const before = (await stored()).gauges["pvl-REAL"];
    const [head, row, ...rest] = page("pvl").split("Alžbětín");
    const dashes = row!.replace(">42<", ">&mdash;<").replace(">1,760<", ">&mdash;<");
    const dashed = [head, dashes.replaceAll("( 11:00 )", ""), ...rest].join("Alžbětín");
    expect(parseRiverOverview(dashed).find((r) => r.id === "REAL")?.measuredAt).toBeNull();
    await run({
      now: new Date("2026-12-31T10:30:00Z"),
      fetcher: portals({ pvl: [{ body: dashed }] }),
    });
    expect((await stored()).sources.pvl).toBe("2026-12-31T10:30:00.000Z");
    expect((await stored()).gauges["pvl-REAL"]).toEqual(before);
  });

  it("keeps the last reading of a gauge it cannot read and stores the portal's others", async () => {
    await run();
    const before = (await stored()).gauges["pvl-REAL"];
    const body = page("pvl").replace(">1,760<", ">porucha<").replaceAll("30.12.2026", "31.12.2026");
    const result = await run({
      now: new Date("2026-12-31T10:30:00Z"),
      fetcher: portals({ pvl: [{ body }] }),
    });
    expect(result).toMatchObject({ status: "collected", problem: null });
    const { sources, gauges } = await stored();
    expect(sources.pvl).toBe("2026-12-31T10:30:00.000Z");
    expect(gauges["pvl-REAL"]).toEqual(before);
    expect(gauges["pvl-VLOL"]!.measuredAt).toMatch(/^2026-12-31/);
    expect(lines.filter((line) => line.includes("LG Alžbětín, flow"))).toHaveLength(1);
  });

  it("takes a page where most gauges cannot be read as a failure", async () => {
    const body = page("pvl").replace(/\( \d{1,2}:\d{2} \)/g, "[ 11:00 ]");
    expect(await run({ fetcher: portals({ pvl: [{ body }] }) })).toMatchObject({
      problem: expect.stringMatching(/^Povodí Vltavy: only \d of 8 .*LG /),
    });
    expect((await stored()).sources).not.toHaveProperty("pvl");
  });

  it("names a gauge the registry lacks, and publishes neither it nor an ignored one", async () => {
    const [first, second, ...rest] = registry.gauges;
    const smaller = {
      ...registry,
      gauges: rest,
      ignored: [{ source: second!.source, id: second!.id, oid: second!.oid, reason: "no flow" }],
    };
    await run({ registry: smaller });
    const { gauges } = await stored();
    expect(gauges).not.toHaveProperty(`${first!.source}-${first!.id}`);
    expect(gauges).not.toHaveProperty(`${second!.source}-${second!.id}`);
    const named = lines.filter((line) => line.includes("not in the registry"));
    expect(named).toHaveLength(1);
    expect(named[0]).toContain(first!.name);
    expect(named[0]).not.toContain(second!.name);
  });
});

describe("readPovodiReadings", () => {
  it("gives null without the file and warns about a broken one", async () => {
    expect(await readPovodiReadings(dataDir)).toBeNull();
    await run();
    const { writeFile } = await import("node:fs/promises");
    await writeFile(join(dataDir, POVODI_FILE), "{");
    const warnings: string[] = [];
    expect(await readPovodiReadings(dataDir, (w) => warnings.push(w))).toBeNull();
    expect(warnings).toHaveLength(1);
  });
});

describe("gaugePage", () => {
  it("is the address of the station's own page", () => {
    expect(gaugePage({ source: "pvl", id: "OTTO", oid: "2" })).toBe(
      "https://www.pvl.cz/portal/SaP/cz/pc/Mereni.aspx?id=OTTO&oid=2",
    );
  });
});
