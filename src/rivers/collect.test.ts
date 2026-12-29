import { describe, expect, it } from "vitest";
import { chmiUrls } from "./chmi.ts";
import { collectRivers, type CollectRiversResult } from "./collect.ts";
import type { PageFetcher } from "../scraper/collect.ts";
import type { FetchResult } from "../scraper/http.ts";
import {
  RiverReadingsSchema,
  type RiverGauge,
  type RiverReadings,
  type RiverRegistry,
} from "../shared/rivers.ts";

const now = new Date("2026-12-29T08:30:00Z");
const objId = (i: number) => `0-203-1-${String(i).padStart(6, "0")}`;

const gauge = (i: number): RiverGauge => ({
  id: String(i).padStart(6, "0"),
  objId: objId(i),
  slug: `reka-${i}`,
  river: "Řeka",
  name: `Stanice ${i}`,
  area: "labe",
  lat: 50,
  lon: 15,
  x: 400,
  y: 250,
  url: null,
  meanFlow: null,
  curve: null,
  flood: null,
  rank: i,
});
const registryOf = (count: number): RiverRegistry => ({
  schemaVersion: 1,
  builtAt: "2026-12-29T00:00:00.000Z",
  gauges: Array.from({ length: count }, (_, i) => gauge(i)),
});

const readingFile = (level: number) =>
  JSON.stringify({
    objList: [
      {
        tsList: [
          { tsConID: "H", tsData: [{ dt: "2026-12-29T08:10:00Z", value: level, affected: 0 }] },
          { tsConID: "Q", tsData: [{ dt: "2026-12-29T08:10:00Z", value: 1.5, affected: 0 }] },
        ],
      },
    ],
  });
const gaugeList = (ids: number[]) =>
  JSON.stringify({
    data: {
      data: {
        header:
          "objID,DBC,STATION_NAME,STREAM_NAME,GEOGR1,GEOGR2,SPA_TYP,SPA1H,SPA2H,SPA3H,SPA1Q,SPA2Q,SPA3Q",
        values: ids.map((i) => [
          objId(i),
          String(i).padStart(6, "0"),
          `Stanice ${i}`,
          "Řeka",
          50,
          15,
          "H",
          null,
          null,
          null,
          null,
          null,
          null,
        ]),
      },
    },
  });

type Answer = { status: number | null; body?: string };
interface Fake extends PageFetcher {
  urls: string[];
}
/** Answers every gauge file with a reading unless `special` says otherwise. */
function fake(count: number, special: (url: string) => Answer | undefined = () => undefined): Fake {
  const urls: string[] = [];
  return {
    urls,
    async get(url): Promise<FetchResult> {
      urls.push(url);
      const answer: Answer =
        special(url) ??
        (url === chmiUrls.robots
          ? { status: 404 }
          : url === chmiUrls.gaugeList
            ? { status: 200, body: gaugeList(Array.from({ length: count }, (_, i) => i)) }
            : { status: 200, body: readingFile(100) });
      return {
        url,
        finalUrl: url,
        status: answer.status,
        body: answer.body ?? "",
        error: answer.status === null ? "fetch failed" : null,
        attempts: 1,
        durationMs: 1,
      };
    },
  };
}
const gaugeFiles = (f: Fake) => f.urls.filter((u) => u.includes("/now/data/"));
const previousOf = (ids: number[]): RiverReadings => ({
  schemaVersion: 1,
  collectedAt: "2026-12-28T08:30:00.000Z",
  gauges: Object.fromEntries(
    ids.map((i) => [
      String(i).padStart(6, "0"),
      {
        measuredAt: "2026-12-28T08:10:00.000Z",
        flow: 9,
        level: 77,
        flowChange3h: null,
        levelChange3h: null,
        affected: false,
      },
    ]),
  ),
  kept: [],
  unregistered: [],
});
const expectOk = (result: CollectRiversResult) => {
  if (!result.ok) throw new Error(`expected ok, got: ${result.reason}`);
  return result;
};

// One test per scenario of the river-data-collection spec.
describe("collectRivers", () => {
  it("makes one robots.txt, one gauge-list and one request per registered gauge", async () => {
    const fetcher = fake(547);
    const result = expectOk(
      await collectRivers({ fetcher, registry: registryOf(547), previous: null, now }),
    );
    expect(result.requests).toBe(549);
    expect(fetcher.urls.slice(0, 3)).toEqual([
      chmiUrls.robots,
      chmiUrls.gaugeList,
      chmiUrls.reading(objId(0)),
    ]);
    expect(Object.keys(result.readings.gauges)).toHaveLength(547);
    expect(result.readings.gauges["000007"]).toMatchObject({
      measuredAt: "2026-12-29T08:10:00.000Z",
      level: 100,
      flow: 1.5,
    });
    expect(result.readings).toMatchObject({
      collectedAt: "2026-12-29T08:30:00.000Z",
      kept: [],
      unregistered: [],
    });
    expect(() => RiverReadingsSchema.parse(result.readings)).not.toThrow();
  });

  it("keeps a gauge's previous value when its file is missing", async () => {
    const fetcher = fake(20, (url) =>
      url === chmiUrls.reading(objId(3)) ? { status: 404 } : undefined,
    );
    const result = expectOk(
      await collectRivers({ fetcher, registry: registryOf(20), previous: previousOf([3, 4]), now }),
    );
    expect(result.readings.gauges["000003"]).toMatchObject({
      measuredAt: "2026-12-28T08:10:00.000Z",
      level: 77,
    });
    expect(result.readings.gauges["000004"]).toMatchObject({ level: 100 });
    expect(result.readings.kept).toEqual(["000003"]);
  });

  it("keeps the previous value for an empty or unreadable file, and stores nothing without one", async () => {
    const empty = JSON.stringify({ objList: [{ tsList: [{ tsConID: "H", tsData: [] }] }] });
    const fetcher = fake(20, (url) =>
      url === chmiUrls.reading(objId(1))
        ? { status: 200, body: empty }
        : url === chmiUrls.reading(objId(2))
          ? { status: 200, body: "<html>error</html>" }
          : url === chmiUrls.reading(objId(5))
            ? { status: 200, body: empty }
            : undefined,
    );
    const result = expectOk(
      await collectRivers({ fetcher, registry: registryOf(20), previous: previousOf([1, 2]), now }),
    );
    expect(result.readings.kept).toEqual(["000001", "000002"]);
    expect(result.readings.gauges["000005"]).toBeUndefined();
    expect(Object.keys(result.readings.gauges)).toHaveLength(19);
  });

  it("fails when fewer than 70 % of the gauges give a value", async () => {
    // Every other file is empty until 300 of 547 have a value; never ten failures in a row.
    const empty = JSON.stringify({ objList: [] });
    let served = 0;
    const fetcher = fake(547, (url) => {
      if (!url.includes("/now/data/")) return undefined;
      served += 1;
      return served > 300 ? { status: 200, body: empty } : undefined;
    });
    const result = await collectRivers({
      fetcher,
      registry: registryOf(547),
      previous: previousOf([0]),
      now,
    });
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.reason).toMatch(/300 of 547/);
  });

  it("succeeds at exactly 70 %", async () => {
    let served = 0;
    const fetcher = fake(10, (url) => {
      if (!url.includes("/now/data/")) return undefined;
      served += 1;
      return served > 7 ? { status: 200, body: JSON.stringify({ objList: [] }) } : undefined;
    });
    expect(
      (await collectRivers({ fetcher, registry: registryOf(10), previous: null, now })).ok,
    ).toBe(true);
  });

  it("stops at the tenth failed file in a row", async () => {
    const fetcher = fake(547, (url) => (url.includes("/now/data/") ? { status: 503 } : undefined));
    const result = await collectRivers({ fetcher, registry: registryOf(547), previous: null, now });
    expect(result.ok).toBe(false);
    expect(gaugeFiles(fetcher)).toHaveLength(10);
    expect(result.ok ? "" : result.reason).toMatch(/10 gauge files in a row/);
  });

  it("does not stop for failures that are not in a row", async () => {
    let n = 0;
    const fetcher = fake(60, (url) => {
      if (!url.includes("/now/data/")) return undefined;
      n += 1;
      return n % 5 === 0 ? { status: null } : undefined;
    });
    const result = expectOk(
      await collectRivers({ fetcher, registry: registryOf(60), previous: null, now }),
    );
    expect(gaugeFiles(fetcher)).toHaveLength(60);
    expect(Object.keys(result.readings.gauges)).toHaveLength(48);
  });

  it("fetches no gauge file when robots.txt disallows them", async () => {
    const fetcher = fake(20, (url) =>
      url === chmiUrls.robots
        ? { status: 200, body: "User-agent: *\nDisallow: /hydrology/now/data/\n" }
        : undefined,
    );
    const result = await collectRivers({ fetcher, registry: registryOf(20), previous: null, now });
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.reason).toMatch(/blocked/);
    expect(fetcher.urls).toEqual([chmiUrls.robots]);
  });

  it("treats an unreachable robots.txt as a failure and fetches nothing else", async () => {
    const fetcher = fake(20, (url) => (url === chmiUrls.robots ? { status: null } : undefined));
    const result = await collectRivers({ fetcher, registry: registryOf(20), previous: null, now });
    expect(result.ok).toBe(false);
    expect(fetcher.urls).toEqual([chmiUrls.robots]);
  });

  it("names gauges of ČHMÚ's list that the registry lacks, and does not collect them", async () => {
    const fetcher = fake(22);
    const result = expectOk(
      await collectRivers({ fetcher, registry: registryOf(20), previous: null, now }),
    );
    expect(result.readings.unregistered).toEqual([objId(20), objId(21)]);
    expect(Object.keys(result.readings.gauges)).toHaveLength(20);
    expect(gaugeFiles(fetcher)).toHaveLength(20);
  });

  it("goes on without the gauge list, with a warning", async () => {
    const fetcher = fake(20, (url) => (url === chmiUrls.gaugeList ? { status: 500 } : undefined));
    const result = expectOk(
      await collectRivers({ fetcher, registry: registryOf(20), previous: null, now }),
    );
    expect(result.readings.unregistered).toEqual([]);
    expect(result.warnings.join(" ")).toMatch(/gauge list/);
  });

  it("counts the client's retries as requests", async () => {
    const base = fake(5);
    const fetcher: PageFetcher = {
      async get(url) {
        return { ...(await base.get(url)), attempts: url.includes("/now/data/") ? 3 : 1 };
      },
    };
    const result = await collectRivers({ fetcher, registry: registryOf(5), previous: null, now });
    expect(result.requests).toBe(2 + 5 * 3);
  });
});
