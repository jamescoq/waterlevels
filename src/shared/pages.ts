/**
 * Addresses of the site's pages (search-visibility spec, "A page per station").
 * Shared by the browser and the prerender step, so both agree on every URL. No schemas here:
 * the browser needs the addresses, and the library behind the schemas is as large as the pages'
 * own script.
 */
import { folded } from "./areas.ts";

export const SITE_ORIGIN = "https://stavvody.cz";
export const STATION_PATH_PREFIX = "/nadrz/";
/** Title of the reservoir map, the site's home page. */
export const HOME_TITLE = "Stav vody v přehradách – hladiny a naplnění nádrží v ČR";

/** The river map (river-map spec). */
export const RIVERS_PATH = "/reky/";
/** Places on each map, for the switch between them: a page has only its own map's data. */
export const MAP_COUNTS = { nadrze: 117, reky: 658 };
/** Query parameter of a selected gauge. `stanice` belongs to the reservoirs (web/data.ts). */
export const GAUGE_PARAM = "vodocet";
/** Shown where ČHMÚ gives a gauge no river. */
export const NO_RIVER_NAME = "Tok neuveden";

/** "Sázava" + "Kácov" → "sazava-kacov"; a gauge without a river is named by itself. */
export function gaugeSlug(river: string, name: string): string {
  const known = river.trim() !== "" && river !== NO_RIVER_NAME;
  return folded(known ? `${river} ${name}` : name);
}

/** Path of a station's history under the site's root. */
export const historyPath = (id: string) => `data/history/${id}.json`;

/** "pvl-orlik" → "orlik": the station id without its source prefix. */
export const stationSlug = (id: string) => id.replace(/^[a-z]+-/, "");

/** "pvl-orlik" → "/nadrz/orlik/" */
export const stationPath = (id: string) => `${STATION_PATH_PREFIX}${stationSlug(id)}/`;

/** The station id a path points to, or null for any other page or an unknown slug. */
export function stationIdFromPath(pathname: string, ids: readonly string[]): string | null {
  const match = /^\/nadrz\/([a-z0-9-]+)\/?$/.exec(pathname);
  if (!match) return null;
  return ids.find((id) => stationSlug(id) === match[1]) ?? null;
}

/** Throws when two stations would share a page. */
export function assertUniqueSlugs(ids: readonly string[]): void {
  const seen = new Map<string, string>();
  for (const id of ids) {
    const slug = stationSlug(id);
    const other = seen.get(slug);
    if (other) throw new Error(`Stations ${other} and ${id} would share /nadrz/${slug}/`);
    seen.set(slug, id);
  }
}
