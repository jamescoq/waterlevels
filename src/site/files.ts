/**
 * Pages and files the prerender step writes (search-visibility spec, "Readable without
 * JavaScript" and "Crawler and AI files"). Pure, so they are unit-tested; the I/O lives in
 * scripts/site/prerender.ts.
 */
import { changeText, formatDateTime, levelText } from "../web/format.ts";
import { shownFill, statusLabel, type View } from "../web/model.ts";
import { headlineText } from "../shared/headline.ts";
import { SITE_ORIGIN, stationPath } from "../shared/pages.ts";
import { headTags, scriptJson, type PageMeta } from "./meta.ts";
import { INITIAL_DATA_ID } from "../web/data.ts";
import type { Latest } from "../shared/latest.ts";
import { RIVERS_PATH, type Rivers } from "../shared/rivers.ts";

/** The template's own <title> and description, which headTags() replaces. */
const TEMPLATE_HEAD = /<title>[\s\S]*?<\/title>\s*<meta\s+name="description"[\s\S]*?\/>/;
const EMPTY_APP = '<div id="app"></div>';

export interface PageParts {
  meta: PageMeta;
  /** Rendered body of #app. */
  appHtml: string;
  /** Data the page starts from (the river page: rivers.json); null for pages without the app (404). */
  latest: Latest | Rivers | null;
}

/** A page from Vite's built HTML: its head tags, the rendered app and the embedded data. */
export function pageHtml(template: string, { meta, appHtml, latest }: PageParts): string {
  if (!TEMPLATE_HEAD.test(template)) throw new Error("Template has no <title> + description");
  let html = template.replace(TEMPLATE_HEAD, () => headTags(meta));
  if (latest === null) {
    // No app on this page: drop the script and its preloads, keep the stylesheet.
    html = html
      .replace(/\s*<script type="module"[^>]*><\/script>/g, "")
      .replace(/\s*<link rel="modulepreload"[^>]*>/g, "")
      .replace(/\s*<noscript>[\s\S]*?<\/noscript>/, "");
  }
  if (appHtml) {
    if (!html.includes(EMPTY_APP)) throw new Error('Template has no empty <div id="app">');
    const data =
      latest === null
        ? ""
        : `\n    <script type="application/json" id="${INITIAL_DATA_ID}">${scriptJson(latest)}</script>`;
    html = html.replace(EMPTY_APP, () => `<div id="app">${appHtml}</div>${data}`);
  }
  return html;
}

/** Head tags for a static page (the methodology page keeps its own title and description). */
export function staticPageHtml(
  html: string,
  meta: Omit<PageMeta, "title" | "description">,
): string {
  const title = /<title>([\s\S]*?)<\/title>/.exec(html)?.[1];
  const description = /<meta\s+name="description"\s+content="([^"]*)"/.exec(html)?.[1];
  if (title === undefined || description === undefined)
    throw new Error("Page has no title or description");
  const unescape = (s: string) =>
    s
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");
  return html.replace(TEMPLATE_HEAD, () =>
    headTags({ ...meta, title: unescape(title.trim()), description: unescape(description.trim()) }),
  );
}

/** YYYY-MM-DD in Prague time. */
export const pragueDate = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague" }).format(new Date(iso));

export interface SitemapEntry {
  path: string;
  lastmod?: string;
}

/** Every page of the site: the home page, the methodology, the river page and the stations. */
export function sitemapEntries(
  stations: readonly { id: string }[],
  lastmod: string,
): SitemapEntry[] {
  return [
    { path: "/", lastmod },
    { path: "/metodika/" },
    { path: RIVERS_PATH, lastmod },
    ...stations.map((s) => ({ path: stationPath(s.id), lastmod })),
  ];
}

export function sitemapXml(entries: SitemapEntry[]): string {
  const urls = entries.map(
    (e) =>
      `  <url>\n    <loc>${SITE_ORIGIN}${e.path}</loc>${e.lastmod ? `\n    <lastmod>${e.lastmod}</lastmod>` : ""}\n  </url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

const cell = (value: string) => value.replace(/\|/g, "\\|").replace(/\u00a0/g, " ");
const pct = (value: number | null) => (value === null ? "–" : `${Math.round(value)} %`);

/** The day's state as Markdown for AI assistants and readers of plain text (/stav.md). */
export function stavMarkdown(view: View, builtAt: string): string {
  const lines: string[] = [
    "# Stav nádrží – aktuální naplnění českých přehrad",
    "",
    `Zdroj: ${SITE_ORIGIN}/ · neoficiální přehled dat státních podniků Povodí Vltavy, Labe, Ohře, Moravy a Odry.`,
    `Vygenerováno: ${formatDateTime(builtAt)} (čas Praha).`,
  ];
  if (view.lastSuccessfulFetch === null) {
    lines.push("", "Data zatím nejsou k dispozici.");
    return `${lines.join("\n")}\n`;
  }
  const text = headlineText(view.headline);
  lines.push(
    `Poslední stažení dat z webů Povodí: ${formatDateTime(view.lastSuccessfulFetch)}.`,
    "",
    "## Souhrn",
    "",
    cell(`${text.main}.`),
  );
  if (text.weighted) lines.push("", cell(text.weighted));
  lines.push(
    "",
    "Naplnění je procento zásobního prostoru nádrže (voda pro odběry a nadlepšování průtoků). Stavy: Nad zásobní hladinou (voda i v retenčním prostoru), Vysoká zásoba (70 % a více), Střední zásoba (40–70 %), Nízká zásoba (pod 40 %), Plánované snížení (záměrné snížení správcem), Jen hladina (naplnění Povodí neuvádí nebo nemá smysl), Bez dat (měření chybí nebo je starší než 36 hodin).",
  );
  for (const group of view.groups) {
    lines.push(
      "",
      `## ${group.title}`,
      "",
      "| Nádrž | Tok | Stav | Naplnění | Hladina | Změna od včerejška | Měřeno |",
      "| --- | --- | --- | --- | --- | --- | --- |",
    );
    for (const s of group.stations) {
      const change = s.status === "no-data" ? "–" : changeText(s.changeCm).text;
      lines.push(
        `| [${cell(s.name)}](${SITE_ORIGIN}${stationPath(s.id)}) | ${cell(s.river)} | ${statusLabel(s.status)} | ${pct(shownFill(s))} | ${cell(levelText(s.level))} | ${cell(change)} | ${s.measuredAt ? cell(formatDateTime(s.measuredAt)) : "–"} |`,
      );
    }
  }
  lines.push(
    "",
    "## Zdroje a upozornění",
    "",
    "Data jednou denně přebíráme z veřejných webů státních podniků Povodí; u každé nádrže je čas měření. Jde o provozní data bez záruky. Stav nádrží je neoficiální projekt, nejde o službu Povodí ani státu. Jak data vznikají: " +
      `${SITE_ORIGIN}/metodika/`,
  );
  return `${lines.join("\n")}\n`;
}
