/**
 * The selected gauge in the address: /reky/?vodocet={slug} (river-map spec, "Link to a gauge").
 * The reservoirs' parameter `stanice` is not touched here.
 */
import { GAUGE_PARAM, RIVERS_PATH, gaugeSlug } from "../../shared/rivers.ts";

/**
 * The gauge the address points to, or null. A value written with capitals or diacritics is
 * rewritten to its slug, and an unknown one is removed, through `replace`.
 */
export function resolveGauge(
  slugs: readonly string[],
  loc: Pick<Location, "pathname" | "search" | "hash">,
  replace: (url: string) => void,
): string | null {
  const wanted = new URLSearchParams(loc.search).get(GAUGE_PARAM);
  if (wanted === null) return null;
  const slug = gaugeSlug("", wanted);
  const known = slugs.includes(slug) ? slug : null;
  if (known !== wanted) replace(gaugeUrl(known, loc));
  return known;
}

/** The river page's address with `slug` selected, keeping other parameters (e.g. ?ted=). */
export function gaugeUrl(slug: string | null, loc: Pick<Location, "search" | "hash">): string {
  const params = new URLSearchParams(loc.search);
  params.delete(GAUGE_PARAM);
  if (slug !== null) params.set(GAUGE_PARAM, slug);
  const query = params.toString();
  return `${RIVERS_PATH}${query ? `?${query}` : ""}${loc.hash}`;
}
