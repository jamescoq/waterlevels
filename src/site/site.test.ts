import { beforeAll, describe, expect, it } from "vitest";
import { pageHtml, pragueDate, sitemapXml, staticPageHtml, stavMarkdown } from "./files.ts";
import { headTags, homeMeta, scriptJson, stationMeta, type PageMeta } from "./meta.ts";
import { buildView, type View } from "../web/model.ts";
import { FIXTURE_NOW, fixtureLatest } from "../../test/fixture-latest.ts";
import type { Latest } from "../shared/latest.ts";

let latest: Latest;
let view: View;
beforeAll(async () => {
  latest = await fixtureLatest();
  view = buildView(latest, FIXTURE_NOW);
});

const coordinates = new Map([["pod-slezska-harta", { lat: 49.8251234, lon: 17.4567891 }]]);
const jsonLd = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    (m) => JSON.parse(m[1]!) as Record<string, unknown>,
  );
const template = `<!doctype html>
<html lang="cs">
  <head>
    <title>Stav nádrží – mapa ČR</title>
    <meta
      name="description"
      content="Starý popis."
    />
    <script type="module" crossorigin src="/assets/main.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/styles.js">
    <link rel="stylesheet" crossorigin href="/assets/styles.css">
  </head>
  <body>
    <div id="app"></div>
    <noscript>Bez JavaScriptu.</noscript>
  </body>
</html>`;

describe("head tags (search-visibility spec, Metadata and link previews)", () => {
  it("gives the home page its title, canonical address, preview tags and structured data", () => {
    const head = headTags(homeMeta(view, latest.builtAt));
    expect(head).toContain(
      "<title>Stav nádrží – aktuální naplnění českých přehrad na mapě</title>",
    );
    expect(head).toContain('<link rel="canonical" href="https://stavvody.cz/" />');
    expect(head).toContain('<meta property="og:image" content="https://stavvody.cz/og.png" />');
    expect(head).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(head).toMatch(
      /<meta name="description" content="Mapa naplnění 117 českých přehrad[^"]*v 41 z 117 nádrží/,
    );
    const [site, dataset, faq] = jsonLd(head);
    expect(site).toMatchObject({ "@type": "WebSite", url: "https://stavvody.cz/" });
    expect(dataset).toMatchObject({
      "@type": "Dataset",
      dateModified: latest.builtAt,
      isAccessibleForFree: true,
      temporalCoverage: "2026-11-23/..",
    });
    expect(dataset).not.toHaveProperty("license");
    expect(faq).toMatchObject({ "@type": "FAQPage" });
    expect((faq!.mainEntity as unknown[]).length).toBe(5);
  });

  it("describes a zero-height storage zone without a fill", () => {
    const meta = stationMeta(view.byId.get("pmo-nove-mlyny-stredni-nadrz")!, coordinates);
    expect(meta.description.replaceAll("\u00a0", " ")).toMatch(
      /^VD Nové Mlýny - Střední nádrž \(Dyje\): hladina [\d,]+ m n\. m\. \(22\. 11\. 2026\), zásobní prostor nemá výšku, proto naplnění neuvádíme\./,
    );
    expect(meta.description).not.toMatch(/\d\s?%/);
  });

  it("describes a station page with its fill, level and place", () => {
    const meta = stationMeta(view.byId.get("pod-slezska-harta")!, coordinates);
    const head = headTags(meta);
    expect(meta.path).toBe("/nadrz/slezska-harta/");
    expect(head).toContain(
      "<title>VD Slezská Harta – aktuální stav vody a naplnění | Stav nádrží</title>",
    );
    expect(head).toContain(
      '<link rel="canonical" href="https://stavvody.cz/nadrz/slezska-harta/" />',
    );
    expect(meta.description.replaceAll("\u00a0", " ")).toBe(
      "VD Slezská Harta (Moravice): zásobní prostor naplněn na 79 %, hladina 491,13 m n. m. (22. 11. 2026). Denně aktualizovaná data Povodí Odry, neoficiální přehled.",
    );
    const [reservoir, breadcrumbs] = jsonLd(head);
    expect(reservoir).toMatchObject({
      "@type": "Reservoir",
      name: "VD Slezská Harta",
      geo: { "@type": "GeoCoordinates", latitude: 49.82512, longitude: 17.45679 },
      additionalProperty: [
        { name: "Naplnění zásobního prostoru", value: 79, unitText: "%" },
        { name: "Hladina", value: 491.13, unitText: "m n. m." },
        { name: "Čas měření" },
      ],
    });
    expect(breadcrumbs).toMatchObject({ "@type": "BreadcrumbList" });
  });

  it("claims no figures for a station without data", () => {
    const meta = stationMeta(view.byId.get("poh-flaje")!, coordinates);
    expect(meta.description).toBe(
      "VD Fláje (Flájský potok): data z Povodí Ohře zatím nestahujeme. Neoficiální přehled dat státních podniků Povodí.",
    );
    expect(meta.jsonLd[0]).not.toHaveProperty("additionalProperty");
    expect(meta.jsonLd[0]).not.toHaveProperty("geo");
  });

  it("marks a page noindex without a canonical address", () => {
    const head = headTags({
      path: "/404.html",
      title: "T",
      description: "D",
      jsonLd: [],
      noindex: true,
    });
    expect(head).toContain('<meta name="robots" content="noindex" />');
    expect(head).not.toContain("canonical");
  });

  it("escapes text that could end a script or an attribute", () => {
    expect(scriptJson({ a: "</script>\u2028" })).toBe('{"a":"\\u003c/script>\\u2028"}');
    const head = headTags({ path: "/", title: 'A "B" <C>', description: "x & y", jsonLd: [] });
    expect(head).toContain('<title>A "B" &lt;C&gt;</title>');
    expect(head).toContain('content="A &quot;B&quot; &lt;C&gt;"');
    expect(head).toContain('content="x &amp; y"');
  });
});

describe("built pages (search-visibility spec, Readable without JavaScript)", () => {
  const meta: PageMeta = { path: "/", title: "Titulek", description: "Popis", jsonLd: [] };

  it("puts the rendered app, the head tags and the day's data into the template", () => {
    const html = pageHtml(template, { meta, appHtml: "<p>Obsah</p>", latest });
    expect(html).toContain("<title>Titulek</title>");
    expect(html).not.toContain("Starý popis");
    expect(html).toContain('<div id="app"><p>Obsah</p></div>');
    const data = /<script type="application\/json" id="initial-data">([\s\S]*?)<\/script>/.exec(
      html,
    );
    expect(JSON.parse(data![1]!)).toEqual(latest);
    expect(html).toContain('<script type="module"');
  });

  it("writes a page without the app script when there is no data", () => {
    const html = pageHtml(template, { meta, appHtml: "<p>404</p>", latest: null });
    expect(html).not.toContain("<script");
    expect(html).not.toContain("modulepreload");
    expect(html).not.toContain("noscript");
    expect(html).toContain('<link rel="stylesheet" crossorigin href="/assets/styles.css">');
  });

  it("adds head tags to a static page and keeps its own title and description", () => {
    const html = staticPageHtml(template.replace("Starý popis.", "Popis &quot;metodiky&quot;."), {
      path: "/metodika/",
      jsonLd: [],
    });
    expect(html).toContain("<title>Stav nádrží – mapa ČR</title>");
    expect(html).toContain(
      '<meta property="og:description" content="Popis &quot;metodiky&quot;." />',
    );
    expect(html).toContain('<link rel="canonical" href="https://stavvody.cz/metodika/" />');
  });
});

describe("crawler and AI files (search-visibility spec)", () => {
  it("lists every page in the sitemap with the build date", () => {
    expect(pragueDate("2026-11-22T23:30:00Z")).toBe("2026-11-23");
    const xml = sitemapXml([{ path: "/", lastmod: "2026-11-22" }, { path: "/metodika/" }]);
    expect(xml).toContain("<loc>https://stavvody.cz/</loc>\n    <lastmod>2026-11-22</lastmod>");
    expect(xml).toContain("<loc>https://stavvody.cz/metodika/</loc>\n  </url>");
  });

  it("writes the day's state as Markdown", () => {
    const md = stavMarkdown(view, latest.builtAt);
    expect(md).toMatch(/^# Stav nádrží – aktuální naplnění českých přehrad\n/);
    expect(md).toContain("Poslední stažení dat z webů Povodí: 22. 11. 2026, 11:00.");
    expect(md).toContain("V 41 z 117 nádrží je zásoba vody nad 70 %.");
    expect(md).toContain("## Povodí Odry");
    expect(md).toContain(
      "| [VD Slezská Harta](https://stavvody.cz/nadrz/slezska-harta/) | Moravice | Vysoká zásoba | 79 % | 491,13 m n. m. |",
    );
    expect(md).toContain(
      "| [VD Fláje](https://stavvody.cz/nadrz/flaje/) | Flájský potok | Bez dat | – | – | – | – |",
    );
    expect(md).not.toContain("\u00a0");
    // One table row per station.
    expect(md.match(/^\| \[/gm)).toHaveLength(117);
  });
});
