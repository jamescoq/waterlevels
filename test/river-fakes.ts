/** Made-up ČHMÚ answers for tests of the river collection's commands. */
import { chmiUrls } from "../src/rivers/chmi.ts";
import type { PageFetcher } from "../src/scraper/collect.ts";
import type { RiverGauge, RiverRegistry } from "../src/shared/rivers.ts";

const objId = (i: number) => `0-203-1-${String(i).padStart(6, "0")}`;

export const fakeGauge = (i: number): RiverGauge => ({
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

export const fakeRegistry = (count: number): RiverRegistry => ({
  schemaVersion: 1,
  builtAt: "2026-12-29T00:00:00.000Z",
  gauges: Array.from({ length: count }, (_, i) => fakeGauge(i)),
});

export interface FakeChmi extends PageFetcher {
  /** Every URL asked for, in order. */
  urls: string[];
}

/**
 * Answers robots.txt with 404, the gauge list with an empty list and every gauge file with a
 * level of 100 cm measured at `measuredAt`; with `down`, every gauge file with 503.
 */
export function fakeChmi(measuredAt: string, down = false): FakeChmi {
  const urls: string[] = [];
  return {
    urls,
    async get(url) {
      urls.push(url);
      const gaugeFile = url.includes("/now/data/");
      const status = url === chmiUrls.robots ? 404 : gaugeFile && down ? 503 : 200;
      const body = !gaugeFile
        ? JSON.stringify({
            data: {
              data: {
                header:
                  "objID,DBC,STATION_NAME,STREAM_NAME,GEOGR1,GEOGR2,SPA_TYP,SPA1H,SPA2H,SPA3H,SPA1Q,SPA2Q,SPA3Q",
                values: [],
              },
            },
          })
        : JSON.stringify({
            objList: [
              { tsList: [{ tsConID: "H", tsData: [{ dt: measuredAt, value: 100, affected: 0 }] }] },
            ],
          });
      return {
        url,
        finalUrl: url,
        status,
        body: status === 200 ? body : "",
        error: null,
        attempts: 1,
        durationMs: 1,
      };
    },
  };
}
