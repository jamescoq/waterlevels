import type { History } from "../shared/history.ts";
import type { Latest } from "../shared/latest.ts";
import { HOME_TITLE, historyPath, stationIdFromPath, stationPath } from "../shared/pages.ts";

/** Query parameter of the older shared station links (station-detail spec, "Old shared link"). */
export const STATION_PARAM = "stanice";

/** Id of the script element that carries the day's latest.json in a prerendered page. */
export const INITIAL_DATA_ID = "initial-data";

/** The data the build embedded in the page, or null (the Vite dev server embeds nothing). */
export function readEmbeddedLatest(doc: Document = document): Latest | null {
  const text = doc.getElementById(INITIAL_DATA_ID)?.textContent;
  if (!text) return null;
  try {
    return JSON.parse(text) as Latest;
  } catch {
    return null;
  }
}

/**
 * The station the address points to: a station page /nadrz/{slug}/, or an old ?stanice={id}
 * link, which is rewritten to the station page (or dropped when the id is unknown) through
 * `replace`, before anything is counted (search-visibility spec, "Selection follows the address").
 */
export function resolveLocation(
  ids: readonly string[],
  loc: Pick<Location, "pathname" | "search" | "hash">,
  replace: (url: string) => void,
): string | null {
  const params = new URLSearchParams(loc.search);
  const wanted = params.get(STATION_PARAM);
  if (wanted === null) return stationIdFromPath(loc.pathname, ids);
  params.delete(STATION_PARAM);
  const rest = params.toString();
  const known = ids.includes(wanted) ? wanted : null;
  replace(`${known ? stationPath(known) : loc.pathname}${rest ? `?${rest}` : ""}${loc.hash}`);
  return known ?? stationIdFromPath(loc.pathname, ids);
}

/** The address of a selected station, keeping other query parameters (e.g. ?ted= in development). */
export function selectionUrl(id: string, loc: Pick<Location, "search" | "hash">): string {
  const params = new URLSearchParams(loc.search);
  params.delete(STATION_PARAM);
  const rest = params.toString();
  return `${stationPath(id)}${rest ? `?${rest}` : ""}${loc.hash}`;
}

/** The map's own address, once a station's card is closed; other query parameters stay. */
export function homeUrl(loc: Pick<Location, "search" | "hash">): string {
  const params = new URLSearchParams(loc.search);
  params.delete(STATION_PARAM);
  const rest = params.toString();
  return `/${rest ? `?${rest}` : ""}${loc.hash}`;
}

/**
 * A station's own page turns into the map when its card is closed: a bookmark or the browser's
 * share button must not carry the station's name and address any more.
 */
export function becomeHome(doc: Document = document): void {
  doc.title = HOME_TITLE;
  const canonical = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonical) canonical.href = new URL("/", canonical.href).href;
}

/**
 * The page's clock. In development, ?ted=2026-11-22T12:00 sets it, so the fixture data (from
 * 22 November 2026) does not turn into "Bez dat" after 36 hours.
 */
export function pageNow(): Date {
  if (import.meta.env.DEV) {
    const ted = new URLSearchParams(location.search).get("ted");
    if (ted && !Number.isNaN(Date.parse(ted))) return new Date(ted);
  }
  return new Date();
}

/** latest.json, with the build id so a new deploy is fetched despite the 10-minute cache. */
export async function loadLatest(fetchImpl: typeof fetch = fetch): Promise<Latest> {
  const response = await fetchImpl(`/data/latest.json?v=${__BUILD_ID__}`);
  if (!response.ok) throw new Error(`latest.json: HTTP ${response.status}`);
  return (await response.json()) as Latest;
}

/** A station's fill history; every shown station has a file, possibly without points. */
export async function loadHistory(id: string, fetchImpl: typeof fetch = fetch): Promise<History> {
  const path = historyPath(id);
  const response = await fetchImpl(`/${path}?v=${__BUILD_ID__}`);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  const history = (await response.json()) as History;
  if (history.id !== id) throw new Error(`${path}: not the history of ${id}`);
  return history;
}
