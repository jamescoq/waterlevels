/**
 * Prerender step of `pnpm build` (search-visibility change): after `vite build`, writes the home
 * page and one page per station with the day's data already in the HTML, plus 404.html,
 * sitemap.xml and stav.md, and adds the head tags to the methodology page.
 *
 *   tsx scripts/site/prerender.ts [dist]
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { LatestSchema } from "../../src/shared/latest.ts";
import { assertUniqueSlugs, stationPath } from "../../src/shared/pages.ts";
import { StationsFileSchema } from "../../src/shared/registry.ts";
import {
  pageHtml,
  pragueDate,
  sitemapXml,
  staticPageHtml,
  stavMarkdown,
} from "../../src/site/files.ts";
import { homeMeta, SITE_NAME, stationMeta } from "../../src/site/meta.ts";
import { buildView } from "../../src/web/model.ts";
import { renderAppHtml, renderNotFoundHtml } from "../../src/web/ssr.tsx";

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
const template = await readFile(join(dist, "index.html"), "utf8");

assertUniqueSlugs(latest.stations.map((s) => s.id));

// The build's clock is the data's: a page is right on the day it was built, and the browser
// re-renders against its own clock (36-hour rule) as soon as the script runs.
const now = new Date(latest.builtAt);
const view = buildView(latest, now);

await write(
  "index.html",
  pageHtml(template, {
    meta: homeMeta(view, latest.builtAt),
    appHtml: renderAppHtml(latest, null, now),
    latest,
  }),
);
for (const s of view.stations) {
  await write(
    join(stationPath(s.id), "index.html"),
    pageHtml(template, {
      meta: stationMeta(s, coordinates),
      appHtml: renderAppHtml(latest, s.id, now),
      latest,
    }),
  );
}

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
await writeFile(
  metodika,
  staticPageHtml(await readFile(metodika, "utf8"), { path: "/metodika/", jsonLd: [] }),
);

const lastmod = pragueDate(latest.builtAt);
await write(
  "sitemap.xml",
  sitemapXml([
    { path: "/", lastmod },
    { path: "/metodika/" },
    ...view.stations.map((s) => ({ path: stationPath(s.id), lastmod })),
  ]),
);
await write("stav.md", stavMarkdown(view, latest.builtAt));

console.log(
  `Prerendered ${view.stations.length + 1} pages, 404.html, sitemap.xml and stav.md into ${dist}/`,
);
