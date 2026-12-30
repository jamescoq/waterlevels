/**
 * Head tags and structured data of each page (search-visibility spec, "Metadata and link
 * previews" and "Structured data"). Runs at build time; pure, so it is unit-tested.
 */
import { faqItems } from "../web/faq.ts";
import { formatDate, levelText, NBSP } from "../web/format.ts";
import type { View, ViewStation } from "../web/model.ts";
import type { RiverView } from "../web/reky/view.ts";
import { RIVERS_PATH } from "../shared/rivers.ts";
import { headlineText } from "../shared/headline.ts";
import { HOME_TITLE, SITE_ORIGIN, stationPath } from "../shared/pages.ts";
import { SOURCES } from "../scraper/sources.ts";

export const SITE_NAME = "Stav nádrží";
/** Share images, rendered by `pnpm og:build`; all are 1200×630. */
export const OG_SIZE = { width: 1200, height: 630 };
export interface ShareImage {
  path: string;
  alt: string;
}
export const OG_IMAGE: ShareImage = {
  path: "/og.png",
  alt: "Mapa Česka s nádržemi a nápisem Stav nádrží",
};
export const OG_IMAGE_RIVERS: ShareImage = {
  path: "/og-reky.png",
  alt: "Mapa českých řek s měřicími stanicemi a nápisem Stav řek",
};
/** Day of the first stored snapshot: the start of the dataset's temporal coverage. */
export const DATA_START = "2026-11-23";
/** The Povodí portals the data comes from (isBasedOn). */
export const SOURCE_PORTALS = SOURCES.map((s) => s.baseUrl);

export interface PageMeta {
  /** Path on the site, e.g. "/" or "/nadrz/orlik/". */
  path: string;
  title: string;
  description: string;
  /** JSON-LD objects, each written as its own script element. */
  jsonLd: object[];
  /** Share image; the reservoir map unless given. */
  image?: ShareImage;
  noindex?: boolean;
}

/** Coordinates from the registry; latest.json carries only map positions. */
export type Coordinates = ReadonlyMap<string, { lat: number; lon: number }>;

const escapeAttr = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeText = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** JSON that is safe inside a <script> element. */
export const scriptJson = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

/** Everything that goes into <head> besides the stylesheet and script tags Vite writes. */
export function headTags(meta: PageMeta): string {
  const url = `${SITE_ORIGIN}${meta.path}`;
  const image = meta.image ?? OG_IMAGE;
  const lines = [
    `<title>${escapeText(meta.title)}</title>`,
    `<meta name="description" content="${escapeAttr(meta.description)}" />`,
    meta.noindex ? `<meta name="robots" content="noindex" />` : null,
    meta.noindex ? null : `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:locale" content="cs_CZ" />`,
    `<meta property="og:title" content="${escapeAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeAttr(meta.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${SITE_ORIGIN}${image.path}" />`,
    `<meta property="og:image:width" content="${OG_SIZE.width}" />`,
    `<meta property="og:image:height" content="${OG_SIZE.height}" />`,
    `<meta property="og:image:alt" content="${escapeAttr(image.alt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    ...meta.jsonLd.map((item) => `<script type="application/ld+json">${scriptJson(item)}</script>`),
  ];
  return lines.filter((line) => line !== null).join("\n    ");
}

const round5 = (value: number) => Math.round(value * 1e5) / 1e5;
const pct = (value: number) => `${Math.round(value)}${NBSP}%`;

/** One sentence about a station for its description, from the status the page shows. */
export function stationSummary(s: ViewStation): string {
  const where = `${s.name} (${s.river})`;
  const date = s.measuredAt ? ` (${formatDate(s.measuredAt)})` : "";
  const level = s.level !== null ? `hladina ${levelText(s.level)}` : null;
  switch (s.status) {
    case "no-data":
      return s.sourceStatus === "paused" && !s.isLastKnown
        ? `${where}: data z ${s.sourceName} zatím nestahujeme.`
        : `${where}: dnešní měření není k dispozici${level && s.isLastKnown ? `, poslední známá ${level}${date}` : ""}.`;
    case "level-only":
      return `${where}: ${level ?? "hladina neznámá"}${date}, ${
        s.levelOnlyReason === "zero-height-zone"
          ? "zásobní prostor nemá výšku, proto naplnění neuvádíme"
          : "naplnění zásobního prostoru Povodí neuvádí"
      }.`;
    case "planned":
      return `${where}: plánované snížení hladiny správcem${level ? `, ${level}` : ""}${date}.`;
    default:
      return `${where}: zásobní prostor naplněn na ${s.fillPctRaw === null ? "–" : pct(s.fillPctRaw)}${
        level ? `, ${level}` : ""
      }${date}.`;
  }
}

const CZECHIA = {
  "@type": "Place",
  name: "Česko",
  geo: { "@type": "GeoShape", box: "48.55 12.09 51.06 18.86" },
};
const CREATOR = { "@type": "Organization", name: SITE_NAME, url: `${SITE_ORIGIN}/` };

/** The way from the home page to a page below it. */
const breadcrumbs = (name: string, url: string) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_ORIGIN}/` },
    { "@type": "ListItem", position: 2, name, item: url },
  ],
});

export function homeMeta(view: View, builtAt: string): PageMeta {
  const h = view.headline;
  const text = headlineText(h);
  const today =
    h.rated > 0 ? ` Dnes: ${text.main.charAt(0).toLowerCase()}${text.main.slice(1)}.` : "";
  const description = `Mapa naplnění ${h.total} českých přehrad a nádrží podle denních dat státních podniků Povodí.${today}${
    text.weighted ? ` ${text.weighted}` : ""
  }`;
  const faq = faqItems(view);
  return {
    path: "/",
    title: HOME_TITLE,
    description,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: SITE_NAME,
        alternateName: "stavvody.cz",
        url: `${SITE_ORIGIN}/`,
        inLanguage: "cs",
      },
      {
        "@context": "https://schema.org",
        "@type": "Dataset",
        name: "Stav vody v českých přehradách a nádržích",
        description: `Denně aktualizované naplnění zásobních prostorů, hladiny, objemy, přítoky a odtoky ${h.total} nádrží, které sledují státní podniky Povodí Vltavy, Labe, Ohře, Moravy a Odry. Neoficiální souhrn jejich veřejných dat.`,
        url: `${SITE_ORIGIN}/`,
        inLanguage: "cs",
        keywords: [
          "stav vody",
          "přehrady",
          "vodní nádrže",
          "naplnění nádrží",
          "hladina",
          "sucho",
          "Povodí",
          "Česko",
        ],
        isAccessibleForFree: true,
        dateModified: builtAt,
        temporalCoverage: `${DATA_START}/..`,
        spatialCoverage: CZECHIA,
        creator: CREATOR,
        isBasedOn: SOURCE_PORTALS,
        variableMeasured: [
          "Naplnění zásobního prostoru (%)",
          "Hladina (m n. m.)",
          "Objem vody (mil. m³)",
          "Přítok (m³/s)",
          "Odtok (m³/s)",
        ],
        distribution: [
          {
            "@type": "DataDownload",
            encodingFormat: "application/json",
            contentUrl: `${SITE_ORIGIN}/data/latest.json`,
          },
          {
            "@type": "DataDownload",
            encodingFormat: "text/markdown",
            contentUrl: `${SITE_ORIGIN}/stav.md`,
          },
        ],
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };
}

export function stationMeta(s: ViewStation, coordinates: Coordinates): PageMeta {
  const path = stationPath(s.id);
  const url = `${SITE_ORIGIN}${path}`;
  const summary = stationSummary(s);
  const coords = coordinates.get(s.id);
  const properties = [
    s.status !== "no-data" && s.fillPctRaw !== null
      ? {
          "@type": "PropertyValue",
          name: "Naplnění zásobního prostoru",
          value: Math.round(s.fillPctRaw),
          unitText: "%",
        }
      : null,
    s.status !== "no-data" && s.level !== null
      ? { "@type": "PropertyValue", name: "Hladina", value: s.level, unitText: "m n. m." }
      : null,
    s.status !== "no-data" && s.measuredAt
      ? { "@type": "PropertyValue", name: "Čas měření", value: s.measuredAt }
      : null,
  ].filter((p) => p !== null);
  return {
    path,
    title: `${s.name} – aktuální stav vody, hladina a naplnění | ${SITE_NAME}`,
    description:
      s.sourceStatus === "paused"
        ? `${summary} Neoficiální přehled dat státních podniků Povodí.`
        : `${summary} Denně aktualizovaná data ${s.sourceName}, neoficiální přehled.`,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Reservoir",
        name: s.name,
        description: summary,
        url,
        ...(coords && {
          geo: {
            "@type": "GeoCoordinates",
            latitude: round5(coords.lat),
            longitude: round5(coords.lon),
          },
        }),
        containedInPlace: { "@type": "Country", name: "Česko" },
        ...(properties.length > 0 && { additionalProperty: properties }),
      },
      breadcrumbs(s.name, url),
    ],
  };
}

/** Head of the river page (search-visibility spec, "River page readable without JavaScript"). */
export function riverMeta(view: RiverView): PageMeta {
  const url = `${SITE_ORIGIN}${RIVERS_PATH}`;
  return {
    path: RIVERS_PATH,
    title: "Stav vody na řekách – průtoky a hladiny v ČR na mapě",
    description:
      `${view.headline}. Mapa ${view.gauges.length} měřicích stanic na českých řekách: kde je průtok vysoký, běžný nebo nízký ` +
      `oproti tomu, co je tam během roku obvyklé. Data se načítají jednou denně z otevřených dat ČHMÚ a z webů Povodí. Neříká, jestli je řeka sjízdná.`,
    image: OG_IMAGE_RIVERS,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Dataset",
        name: "Stav vody na českých řekách",
        description:
          `Průtoky a výšky hladiny z ${view.gauges.length} měřicích stanic na českých řekách, načítané jednou denně, a porovnání, ` +
          `jestli je průtok vysoký, běžný nebo nízký oproti tomu, co je tam během roku obvyklé. ` +
          `Neoficiální přehled dat ČHMÚ a státních podniků Povodí. Neříká, jestli je řeka sjízdná.`,
        url,
        inLanguage: "cs",
        keywords: [
          "stav vody na řekách",
          "průtok",
          "hladina",
          "řeky",
          "vodočty",
          "ČHMÚ",
          "Povodí",
          "Česko",
        ],
        isAccessibleForFree: true,
        ...(view.collectedAt !== null && { dateModified: view.collectedAt }),
        spatialCoverage: CZECHIA,
        creator: CREATOR,
        // The licence is ČHMÚ's, for its data; none is claimed for the Povodí's data or for this
        // site's own summary.
        isBasedOn: [
          {
            "@type": "CreativeWork",
            name: "Otevřená data ČHMÚ: hydrologie",
            url: "https://opendata.chmi.cz/hydrology/",
            license: "https://creativecommons.org/licenses/by/4.0/",
          },
          { "@type": "CreativeWork", name: "Stavy a průtoky státních podniků Povodí" },
        ],
        variableMeasured: ["Průtok (m³/s)", "Výška hladiny (cm)", "Povodňový stupeň"],
        distribution: [
          {
            "@type": "DataDownload",
            encodingFormat: "application/json",
            contentUrl: `${SITE_ORIGIN}/data/rivers.json`,
          },
        ],
      },
      breadcrumbs("Stav řek", url),
    ],
  };
}
