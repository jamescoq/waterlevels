import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import {
  pageHtml,
  pragueDate,
  sitemapEntries,
  sitemapXml,
  staticPageHtml,
  stavMarkdown,
} from "./files.ts";
import { headTags, homeMeta, riverMeta, scriptJson, stationMeta, type PageMeta } from "./meta.ts";
import { buildView, type View } from "../web/model.ts";
import { buildRiverView } from "../web/reky/view.ts";
import { renderAppHtml, renderRiverHtml } from "../web/ssr.tsx";
import { FIXTURE_NOW, ROOT, fixtureLatest } from "../../test/fixture-latest.ts";
import { RIVERS_NOW, fixtureRivers } from "../../test/fixture-rivers.ts";
import type { Latest } from "../shared/latest.ts";
import { stationPath } from "../shared/pages.ts";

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
      "<title>Stav vody v přehradách – hladiny a naplnění nádrží v ČR</title>",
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
      "<title>VD Slezská Harta – aktuální stav vody, hladina a naplnění | Stav nádrží</title>",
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

  it("links every station page from the home page (Every station page is linked)", () => {
    const html = renderAppHtml(latest, null, FIXTURE_NOW);
    for (const s of latest.stations)
      expect(html).toMatch(new RegExp(`<a [^>]*href="${stationPath(s.id)}"`));
  });

  it("names the station in a station page's only main heading (Main heading)", () => {
    const h1 = (html: string) =>
      [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ""));
    expect(h1(renderAppHtml(latest, "pvl-orlik", FIXTURE_NOW))).toEqual(["VD Orlík"]);
    const home = h1(renderAppHtml(latest, null, FIXTURE_NOW));
    expect(home).toHaveLength(1);
    expect(home[0]).toMatch(/^V \d+ z 117 nádrží/);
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

describe("river page (search-visibility spec, River page readable without JavaScript)", () => {
  const rivers = fixtureRivers();
  const riverView = buildRiverView(rivers, RIVERS_NOW);

  it("has its own title, description with the day's headline, and canonical address", () => {
    const meta = riverMeta(riverView);
    expect(meta.path).toBe("/reky/");
    const head = headTags(meta);
    expect(head).toContain("<title>Stav vody na řekách – průtoky a hladiny v ČR na mapě</title>");
    expect(head).toContain('<link rel="canonical" href="https://stavvody.cz/reky/" />');
    expect(riverView.headline).toMatch(/^Na \d+ z \d+ stanic je vysoký průtok$/);
    expect(head).toContain(`content="${riverView.headline}. `);
    expect(head).toMatch(/<meta name="description" content="[^"]*jednou denně[^"]*ČHMÚ[^"]*"/);
    expect(head).toMatch(
      /<meta name="description" content="[^"]*Neříká, jestli je řeka sjízdná\."/,
    );
  });

  it("has its own share image, which the other pages do not use", () => {
    const head = headTags(riverMeta(riverView));
    expect(head).toContain(
      '<meta property="og:image" content="https://stavvody.cz/og-reky.png" />',
    );
    expect(head).toContain(
      '<meta property="og:image:alt" content="Mapa českých řek s měřicími stanicemi a nápisem Stav řek" />',
    );
    expect(headTags(homeMeta(view, latest.builtAt))).not.toContain("og-reky.png");
  });

  it.each(["og.png", "og-reky.png"])("ships %s at the size the tags state", (file) => {
    const png = readFileSync(join(ROOT, "public", file));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("describes the river data, their source and the way back to the reservoirs", () => {
    const [dataset, breadcrumbs] = jsonLd(headTags(riverMeta(riverView)));
    expect(dataset).toMatchObject({
      "@type": "Dataset",
      name: "Stav vody na českých řekách",
      url: "https://stavvody.cz/reky/",
      isAccessibleForFree: true,
      dateModified: rivers.collectedAt,
      isBasedOn: [
        {
          "@type": "CreativeWork",
          url: "https://opendata.chmi.cz/hydrology/",
          license: "https://creativecommons.org/licenses/by/4.0/",
        },
        { "@type": "CreativeWork", name: "Stavy a průtoky státních podniků Povodí" },
      ],
      distribution: [
        {
          encodingFormat: "application/json",
          contentUrl: "https://stavvody.cz/data/rivers.json",
        },
      ],
    });
    // Google asks for 50 to 5000 characters.
    const { description } = dataset as { description: string };
    expect(description.length).toBeGreaterThan(50);
    expect(description).toContain(`${rivers.gauges.length} měřicích stanic`);
    expect(description).toContain("jednou denně");
    expect(description).toContain("Neoficiální");
    expect(description).toContain("Neříká, jestli je řeka sjízdná.");
    // ČHMÚ's licence is not claimed for the Povodí's data.
    const [, povodi] = (dataset as { isBasedOn: object[] }).isBasedOn;
    expect(povodi).not.toHaveProperty("license");
    expect(description).toContain("ČHMÚ a státních podniků Povodí");
    expect(breadcrumbs).toMatchObject({
      "@type": "BreadcrumbList",
      itemListElement: [
        { position: 1, name: "Stav nádrží", item: "https://stavvody.cz/" },
        { position: 2, name: "Stav řek", item: "https://stavvody.cz/reky/" },
      ],
    });
  });

  it("states no collection date before the first collection", () => {
    const [dataset] = jsonLd(headTags(riverMeta({ ...riverView, collectedAt: null })));
    expect(dataset).not.toHaveProperty("dateModified");
  });

  it("claims no numbers in the description when no gauge is rated", () => {
    const later = buildRiverView(rivers, new Date("2027-02-01T00:00:00Z"));
    const head = headTags(riverMeta(later));
    expect(head).toContain('content="Aktuální data o řekách nejsou k dispozici. ');
  });

  it("carries the headline, the note and every gauge with its state in the HTML", () => {
    const html = renderRiverHtml(rivers, RIVERS_NOW).replace(/&nbsp;|\u00a0/g, " ");
    const headline = /<h1 id="headline" class="headline">(.*?)<\/h1>/.exec(html)![1]!;
    expect(headline.replace(/<[^>]+>/g, "")).toBe(riverView.headline);
    expect(headline).toContain(`<span class="accent">${riverView.headlineCount}</span>`);
    expect(html).toContain("Neříká, jestli je řeka sjízdná.");
    expect(html).toContain("Stav se načítá jednou denně,");
    expect(html.match(/class="gauge-row"/g)).toHaveLength(rivers.gauges.length);
    expect(html).toMatch(
      /<span class="river">Sázava<\/span><span class="name">Kácov<\/span><\/span><span class="what"><span class="state">Běžný průtok<\/span><span class="value num">5,20 m³\/s<\/span>/,
    );
    // The same page the browser renders first: no loading skeleton.
    expect(html).not.toContain("skeleton");
    expect(html).toContain("Stav řek");
  });

  it("embeds the river data for the browser", () => {
    const meta = riverMeta(riverView);
    const html = pageHtml(template, { meta, appHtml: "<p>Řeky</p>", latest: rivers });
    const data = /<script type="application\/json" id="initial-data">([\s\S]*?)<\/script>/.exec(
      html,
    );
    expect(JSON.parse(data![1]!)).toEqual(rivers);
  });
});

describe("methodology of the river map (data-transparency spec, River methodology)", () => {
  const html = readFileSync(join(ROOT, "src/web/metodika/index.html"), "utf8");
  const section = /<section aria-labelledby="reky">([\s\S]*?)<\/section>/.exec(html)?.[1] ?? "";
  const text = section
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  it("has a section the river page's footer links to", () => {
    expect(section).toContain('<h2 id="reky">Řeky</h2>');
  });

  it.each([
    ["the source and its licence", "otevřených dat Českého hydrometeorologického ústavu"],
    ["the licence", "CC BY 4.0"],
    ["how often", "jednou denně"],
    ["what Nízký průtok compares", "nižší než průtok, který stanice překračuje 270 dní"],
    [
      "what Vysoký průtok means (scenario)",
      "Vysoký průtok Průtok, který stanice překračuje méně než 90 dní průměrného roku",
    ],
    ["the whole year, not the season", "s celým rokem, ne s ročním obdobím"],
    ["the 36-hour rule", "starší než 36 hodin"],
    ["the flood-stage mark", "stupně povodňové aktivity"],
    ["the order on the map", "Přednost mají stanice na řekách, na které se jezdí na lodích"],
    ["that the list holds no limits", "neobsahuje žádné limity sjízdnosti"],
    ["that it does not say whether a river can be paddled", "Mapa neříká, jestli je řeka sjízdná"],
    ["that it is not ČHMÚ's service", "není službou ČHMÚ"],
    ["which gauges come from the Povodí", "stanice, které ČHMÚ ve svých datech nemá"],
    ["that ČHMÚ has priority", "Přednost má vždy ČHMÚ"],
    ["how the estimate is made", "z průměrného průtoku a z průtoku překročeného 355 dní v roce"],
    ["how good the estimate is", "asi na 93 % dní"],
    ["why the Vltava cascade is missing", "pouštějí vodu jen část dne"],
    // ČHMÚ's own data do have some of these, and the map shows them.
    [
      "what is not taken from the Povodí",
      "Od Povodí nepřebíráme ani umělé kanály, rakouské stanice",
    ],
  ])("explains %s", (_what, sentence) => {
    expect(text).toContain(sentence);
  });
});

describe("licence section of the methodology (data-transparency spec, Source of each flow)", () => {
  const html = readFileSync(join(ROOT, "src/web/metodika/index.html"), "utf8");
  const section = /<section[^>]*id="licence"[\s\S]*?<\/section>|<h2 id="licence"[\s\S]*?<\/section>/
    .exec(html)![0]
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ");

  it("states CC BY for ČHMÚ's river data only and names the Povodí for the rest", () => {
    expect(section).toContain("Data ČHMÚ o řekách a hranice povodí");
    expect(section).not.toMatch(/ Data o řekách/);
    expect(section).toMatch(
      /Data o nádržích a u části stanic i o řekách patří státním podnikům Povodí/,
    );
  });
});

describe("crawler and AI files (search-visibility spec)", () => {
  it("lists every page in the sitemap with the build date", () => {
    expect(pragueDate("2026-11-22T23:30:00Z")).toBe("2026-11-23");
    const xml = sitemapXml([{ path: "/", lastmod: "2026-11-22" }, { path: "/metodika/" }]);
    expect(xml).toContain("<loc>https://stavvody.cz/</loc>\n    <lastmod>2026-11-22</lastmod>");
    expect(xml).toContain("<loc>https://stavvody.cz/metodika/</loc>\n  </url>");
  });

  it("lists the home page, the methodology, the river page and every station", () => {
    const entries = sitemapEntries(view.stations, "2026-11-22");
    expect(entries).toHaveLength(1 + 1 + 1 + view.stations.length);
    expect(entries.slice(0, 3)).toEqual([
      { path: "/", lastmod: "2026-11-22" },
      { path: "/metodika/" },
      { path: "/reky/", lastmod: "2026-11-22" },
    ]);
    expect(entries.at(-1)!.path).toMatch(/^\/nadrz\/[a-z0-9-]+\/$/);
  });

  it("tells AI tools about the river map and its data", () => {
    const llms = readFileSync(join(ROOT, "public/llms.txt"), "utf8");
    expect(llms).toContain("https://stavvody.cz/reky/");
    expect(llms).toContain("https://stavvody.cz/data/rivers.json");
    expect(llms).toMatch(/jednou denně[^\n]*ČHMÚ/);
    expect(llms).toMatch(/u části stanic[^\n]*Povodí/);
    expect(llms).toContain("neříká, jestli je řeka sjízdná");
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
