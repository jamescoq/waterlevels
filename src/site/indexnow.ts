/**
 * Reports changed pages to the search engines through IndexNow (search-visibility spec, "Changes
 * reported to search engines"; https://www.indexnow.org/documentation). Every build publishes a
 * version of each page's text; the next build compares its own with the live ones, and only
 * pages that differ are reported.
 *
 * Imports nothing outside Node and shared/pages.ts: the deploy's last job runs it without
 * installing the packages.
 */
import { createHash } from "node:crypto";
import { SITE_ORIGIN } from "../shared/pages.ts";

/**
 * Proves that a report comes from this site: the build serves it at /{key}.txt. Public by
 * design; all it allows is reporting addresses of this site.
 */
export const INDEXNOW_KEY = "d4c8fbe6a77ce824d23ad86cd8d4f4b3";
export const INDEXNOW_KEY_PATH = `/${INDEXNOW_KEY}.txt`;
/** Path of a page → version of its text. */
export const VERSIONS_PATH = "/page-versions.json";
export type PageVersions = Record<string, string>;

/**
 * In order of preference. One is enough, the engines pass a report on to each other, and they
 * ask not to be told the same twice; Google does not take part.
 */
const ENGINES = [
  { name: "Seznam", url: "https://search.seznam.cz/indexnow" },
  { name: "Bing", url: "https://www.bing.com/indexnow" },
];

/** Changes when the title, the description or the text of `html` does; markup does not count. */
export function pageVersion(title: string, description: string, html = ""): string {
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return createHash("sha256")
    .update(JSON.stringify([title, description, text]))
    .digest("hex")
    .slice(0, 16);
}

/** The versions in a file, or null when it holds none, e.g. the site's "not found" page. */
export function parseVersions(json: string): PageVersions | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return Object.values(value).every((v) => typeof v === "string") ? (value as PageVersions) : null;
}

/** Paths of the pages that are new, changed or gone; every page when nothing is live. */
export function changedPaths(built: PageVersions, live: PageVersions | null): string[] {
  if (live === null) return Object.keys(built);
  return [
    ...Object.keys(built).filter((path) => built[path] !== live[path]),
    ...Object.keys(live).filter((path) => !(path in built)),
  ];
}

export const submission = (paths: readonly string[]) => ({
  host: new URL(SITE_ORIGIN).host,
  key: INDEXNOW_KEY,
  keyLocation: `${SITE_ORIGIN}${INDEXNOW_KEY_PATH}`,
  urlList: paths.map((path) => `${SITE_ORIGIN}${path}`),
});

/** Tells the first engine that takes the report. Never throws; `lines` say what each answered. */
export async function reportChanges(
  paths: readonly string[],
  send: typeof fetch = fetch,
): Promise<{ ok: boolean; lines: string[] }> {
  if (paths.length === 0) return { ok: true, lines: ["No page changed."] };
  const lines: string[] = [];
  for (const engine of ENGINES) {
    try {
      const response = await send(engine.url, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(submission(paths)),
        signal: AbortSignal.timeout(30_000),
      });
      lines.push(`${engine.name}: ${response.status}`);
      if (response.ok) return { ok: true, lines };
    } catch (err) {
      lines.push(`${engine.name}: ${String(err)}`);
    }
  }
  return { ok: false, lines };
}
