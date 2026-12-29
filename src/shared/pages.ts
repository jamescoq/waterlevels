/**
 * Addresses of the site's pages (search-visibility spec, "A page per station").
 * Shared by the browser and the prerender step, so both agree on every URL.
 */

export const SITE_ORIGIN = "https://stavvody.cz";
export const STATION_PATH_PREFIX = "/nadrz/";
/** The river map (river-map spec). Here and not in rivers.ts, so the reservoir pages' header can link to it without loading the river schemas. */
export const RIVERS_PATH = "/reky/";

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
