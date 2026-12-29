/**
 * One daily collection of the river gauges from ČHMÚ's open data (river-data-collection spec):
 * robots.txt, the gauge list, then the day's file of every registered gauge.
 *
 * Network access goes through a PageFetcher, so the same code runs live (PoliteClient) and
 * against made-up answers in tests.
 */
import { chmiUrls, parseGaugeList, parseReading } from "./chmi.ts";
import type { PageFetcher } from "../scraper/collect.ts";
import { BOT_TOKEN } from "../scraper/config.ts";
import { policyFromResponse } from "../scraper/robots.ts";
import type { RiverReading, RiverReadings, RiverRegistry } from "../shared/rivers.ts";

/** Below this share of gauges with a fresh value the run fails and stores nothing. */
export const MIN_SHARE_WITH_VALUE = 0.7;
/** ČHMÚ is taken to be down, and left alone, after this many failed files in a row. */
export const MAX_FAILURES_IN_A_ROW = 10;

export type CollectRiversResult =
  | { ok: true; readings: RiverReadings; requests: number; warnings: string[] }
  | { ok: false; reason: string; requests: number };

export interface CollectRiversOptions {
  fetcher: PageFetcher;
  registry: RiverRegistry;
  /** The stored rivers/latest.json; a gauge without a fresh value keeps its entry from it. */
  previous: RiverReadings | null;
  /** Start of the run; becomes collectedAt. */
  now: Date;
}

export async function collectRivers(options: CollectRiversOptions): Promise<CollectRiversResult> {
  const { fetcher, registry, previous, now } = options;
  let requests = 0;
  const get = async (url: string) => {
    const result = await fetcher.get(url);
    requests += result.attempts;
    return result;
  };
  const fail = (reason: string): CollectRiversResult => ({ ok: false, reason, requests });

  const robots = await get(chmiUrls.robots);
  if (robots.status === null || robots.status >= 500) {
    return fail(`robots.txt unreachable (${robots.status ?? robots.error})`);
  }
  const policy = policyFromResponse(robots.status, robots.body, BOT_TOKEN);
  const sample = registry.gauges[0]?.objId ?? "x";
  for (const url of [chmiUrls.gaugeList, chmiUrls.reading(sample)]) {
    if (!policy.isAllowed(new URL(url).pathname)) {
      return fail(`blocked: ${new URL(url).pathname} is disallowed by robots.txt`);
    }
  }

  const warnings: string[] = [];
  let unregistered: string[] = [];
  const list = await get(chmiUrls.gaugeList);
  try {
    if (list.status !== 200) throw new Error(String(list.status ?? list.error));
    const registered = new Set(registry.gauges.map((g) => g.objId));
    unregistered = parseGaugeList(JSON.parse(list.body))
      .map((g) => g.objId)
      .filter((objId) => !registered.has(objId));
  } catch (err) {
    warnings.push(
      `ČHMÚ's gauge list could not be read, so new gauges are not named: ${String(err)}`,
    );
  }

  const gauges: Record<string, RiverReading> = {};
  const kept: string[] = [];
  let withValue = 0;
  let failuresInARow = 0;
  for (const gauge of registry.gauges) {
    const response = await get(chmiUrls.reading(gauge.objId));
    let reading: RiverReading | null = null;
    let failure: string | null = null;
    if (response.status !== 200) {
      failure = String(response.status ?? response.error);
    } else {
      try {
        reading = parseReading(JSON.parse(response.body));
      } catch {
        failure = "unreadable file";
      }
    }

    if (failure === null) {
      failuresInARow = 0;
    } else {
      failuresInARow += 1;
      if (failuresInARow >= MAX_FAILURES_IN_A_ROW) {
        return fail(
          `${MAX_FAILURES_IN_A_ROW} gauge files in a row failed, the last one ${gauge.objId} with ${failure}`,
        );
      }
    }

    if (reading !== null) {
      gauges[gauge.id] = reading;
      withValue += 1;
      continue;
    }
    const earlier = previous?.gauges[gauge.id];
    if (earlier) {
      gauges[gauge.id] = earlier;
      kept.push(gauge.id);
    }
  }

  const total = registry.gauges.length;
  if (withValue < MIN_SHARE_WITH_VALUE * total) {
    return fail(
      `only ${withValue} of ${total} gauges gave a value, under ${MIN_SHARE_WITH_VALUE * 100} %`,
    );
  }
  return {
    ok: true,
    readings: {
      schemaVersion: 1,
      collectedAt: now.toISOString(),
      gauges,
      kept,
      unregistered,
    },
    requests,
    warnings,
  };
}
