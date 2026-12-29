/**
 * Reports changed pages to Seznam or Bing after a deploy (src/site/indexnow.ts), in two steps of
 * deploy.yml:
 *
 *   node scripts/site/indexnow.ts changes [dist]   before the deploy: prints the paths of the
 *                                                  built pages that differ from the live site
 *   node scripts/site/indexnow.ts report           after it: reports those in CHANGED_PATHS
 *
 * Only `report` tells anybody anything. A failure is a warning, never a failed deploy.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SITE_ORIGIN } from "../../src/shared/pages.ts";
import {
  changedPaths,
  parseVersions,
  reportChanges,
  VERSIONS_PATH,
} from "../../src/site/indexnow.ts";

const [command, dist = "dist"] = process.argv.slice(2);

/** Null when the live site has none or cannot be read: then every page is reported. */
async function liveVersions() {
  try {
    // The query keeps a cached copy of an earlier deploy from answering.
    const response = await fetch(`${SITE_ORIGIN}${VERSIONS_PATH}?t=${Date.now()}`, {
      signal: AbortSignal.timeout(30_000),
    });
    return response.ok ? parseVersions(await response.text()) : null;
  } catch {
    return null;
  }
}

if (command === "changes") {
  const built = parseVersions(await readFile(join(dist, VERSIONS_PATH), "utf8"));
  if (built === null) throw new Error(`${dist}${VERSIONS_PATH} holds no page versions`);
  console.log(JSON.stringify(changedPaths(built, await liveVersions())));
} else if (command === "report") {
  const paths = JSON.parse(process.env.CHANGED_PATHS ?? "[]") as string[];
  console.log(`Changed pages: ${paths.length}`);
  const { ok, lines } = await reportChanges(paths);
  for (const line of lines) console.log(line);
  if (!ok) console.log("::warning::No search engine took the report of the changed pages.");
} else {
  throw new Error("Usage: node scripts/site/indexnow.ts changes [dist] | report");
}
