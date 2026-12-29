/**
 * Prerender step of `pnpm build` (search-visibility change): after `vite build`, writes the home
 * page, one page per station and the river page with the day's data already in the HTML, plus 404.html,
 * sitemap.xml, stav.md and the files of the reports to search engines (src/site/indexnow.ts), and
 * adds the head tags to the methodology page.
 *
 *   tsx scripts/site/prerender.ts [dist]
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { LatestSchema } from "../../src/shared/latest.ts";
import { assertUniqueSlugs, stationPath } from "../../src/shared/pages.ts";
import { StationsFileSchema } from "../../src/shared/registry.ts";
import { RiversSchema } from "../../src/shared/rivers.ts";
import {
  pageHtml,
  pragueDate,
  sitemapEntries,
  sitemapXml,
  staticPageHtml,
  stavMarkdown,
} from "../../src/site/files.ts";
import {
  INDEXNOW_KEY,
  INDEXNOW_KEY_PATH,
  pageVersion,
  VERSIONS_PATH,
  type PageVersions,
} from "../../src/site/indexnow.ts";
import { homeMeta, riverMeta, SITE_NAME, stationMeta } from "../../src/site/meta.ts";
import { buildView } from "../../src/web/model.ts";
import { buildRiverView } from "../../src/web/reky/view.ts";
import { renderAppHtml, renderNotFoundHtml, renderRiverHtml } from "../../src/web/ssr.tsx";

const dist = process.argv[2] ?? "dist";

async function write(path: string, content: string) {
  await mkdir(dirname(join(dist, path)), { recursive: true });
  await writeFile(join(dist, path), content);
}

const latestPath = join(dist, "data/latest.json");
if (!existsSync(latestPath)) {
  throw new Error(
    `${latestPath} is missing: the pages are prerendered from it. Run \`pnpm dev:data\` (fixture data) or \`pnpm derive\` (deploy) before \`pnpm build\`.`,
  );
}
const latest = LatestSchema.parse(JSON.parse(await readFile(latestPath, "utf8")));
const registry = StationsFileSchema.parse(
  JSON.parse(await readFile("registry/stations.json", "utf8")),
);
const coordinates = new Map(
  registry.stations.flatMap((s) =>
    s.lat !== null && s.lon !== null ? [[s.id, { lat: s.lat, lon: s.lon }] as const] : [],
  ),
);
const riversPath = join(dist, "data/rivers.json");
if (!existsSync(riversPath)) {
  throw new Error(
    `${riversPath} is missing: the river page is prerendered from it. Run \`pnpm dev:data\` (fixture data) or \`pnpm derive\` (deploy) before \`pnpm build\`.`,
  );
}
const rivers = RiversSchema.parse(JSON.parse(await readFile(riversPath, "utf8")));
const template = await readFile(join(dist, "index.html"), "utf8");

assertUniqueSlugs(latest.stations.map((s) => s.id));

// The build's clock is the data's: a page is right on the day it was built, and the browser
// re-renders against its own clock (36-hour rule) as soon as the script runs.
const now = new Date(latest.builtAt);
const view = buildView(latest, now);

const versions: PageVersions = {};

const home = homeMeta(view, latest.builtAt);
const homeApp = renderAppHtml(latest, null, now);
await write("index.html", pageHtml(template, { meta: home, appHtml: homeApp, latest }));
versions[home.path] = pageVersion(home.title, home.description, homeApp);

for (const s of view.stations) {
  const meta = stationMeta(s, coordinates);
  await write(
    join(stationPath(s.id), "index.html"),
    pageHtml(template, { meta, appHtml: renderAppHtml(latest, s.id, now), latest }),
  );
  // The description carries the station's own values. The page also lists every other station,
  // whose changes are not this page's.
  versions[meta.path] = pageVersion(meta.title, meta.description);
}

// The river page, from its own Vite entry (river-map spec): its script and data are not part
// of the reservoir pages.
const riverNow = new Date(rivers.builtAt);
const river = riverMeta(buildRiverView(rivers, riverNow));
const riverApp = renderRiverHtml(rivers, riverNow);
await write(
  "reky/index.html",
  pageHtml(await readFile(join(dist, "reky/index.html"), "utf8"), {
    meta: river,
    appHtml: riverApp,
    latest: rivers,
  }),
);
versions[river.path] = pageVersion(river.title, river.description, riverApp);

await write(
  "404.html",
  pageHtml(template, {
    meta: {
      path: "/404.html",
      title: `Stránka nenalezena – ${SITE_NAME}`,
      description: "Tato adresa na webu Stav nádrží neexistuje.",
      jsonLd: [],
      noindex: true,
    },
    appHtml: renderNotFoundHtml(),
    latest: null,
  }),
);

const metodika = join(dist, "metodika/index.html");
const metodikaHtml = staticPageHtml(await readFile(metodika, "utf8"), {
  path: "/metodika/",
  jsonLd: [],
});
await writeFile(metodika, metodikaHtml);
versions["/metodika/"] = pageVersion("", "", metodikaHtml);

const lastmod = pragueDate(latest.builtAt);
await write("sitemap.xml", sitemapXml(sitemapEntries(view.stations, lastmod)));
await write("stav.md", stavMarkdown(view, latest.builtAt));
await write(INDEXNOW_KEY_PATH, INDEXNOW_KEY);
await write(VERSIONS_PATH, JSON.stringify(versions));

console.log(
  `Prerendered ${view.stations.length + 2} pages (with the river page), 404.html, sitemap.xml and stav.md into ${dist}/`,
);
