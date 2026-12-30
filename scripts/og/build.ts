/**
 * Renders the 1200×630 share images (search-visibility spec, "Metadata and link previews"):
 * public/og.png with every reservoir and public/og-reky.png with the rivers and their gauges,
 * each on the map's relief with its name and the site's address. Circles are one colour on
 * purpose: the images are not updated daily, so they must not suggest a day's state. Run after
 * changing the map, the stations or the gauges:
 *
 *   pnpm dev:data && pnpm og:build
 */
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import type { MapGeometry } from "../../src/shared/geometry.ts";
import { LatestSchema } from "../../src/shared/latest.ts";
import { pathOf, type RiverDetail } from "../../src/shared/river-detail.ts";
import { RiversSchema } from "../../src/shared/rivers.ts";
import { OG_IMAGE, OG_IMAGE_RIVERS, OG_SIZE } from "../../src/site/meta.ts";

/** Inlined, because a page made with setContent may not load file: URLs. */
const dataUrl = async (path: string, type: string) =>
  `data:${type};base64,${(await readFile(path)).toString("base64")}`;
const geometry = JSON.parse(await readFile("public/map/geometry.json", "utf8")) as MapGeometry;
const latest = LatestSchema.parse(JSON.parse(await readFile("public/data/latest.json", "utf8")));
const rivers = RiversSchema.parse(JSON.parse(await readFile("public/data/rivers.json", "utf8")));
const detail = JSON.parse(await readFile("public/map/rivers-detail.json", "utf8")) as RiverDetail;
const { width: W, height: H } = geometry;

const font = async (family: string, weight: number, name: string) => `
  @font-face { font-family: "${family}"; font-weight: ${weight};
    src: url("${await dataUrl(`node_modules/@fontsource/${family.toLowerCase()}/files/${name}`, "font/woff2")}") format("woff2"); }`;
const fonts = (
  await Promise.all([
    font("Outfit", 600, "outfit-latin-600-normal.woff2"),
    font("Outfit", 600, "outfit-latin-ext-600-normal.woff2"),
    font("Inter", 500, "inter-latin-500-normal.woff2"),
    font("Inter", 500, "inter-latin-ext-500-normal.woff2"),
  ])
).join("");
const hillshade = await dataUrl("public/map/hillshade-1760.webp", "image/webp");

const strokes = (feeder: number, tributary: number, main: number, opacity = 1) => `
      <path d="${geometry.rivers.feeder}" stroke="#4FB3F0" stroke-opacity="${0.45 * opacity}" stroke-width="${feeder}"/>
      <path d="${geometry.rivers.tributary}" stroke="#4FB3F0" stroke-opacity="${0.62 * opacity}" stroke-width="${tributary}"/>
      <path d="${geometry.rivers.main}" stroke="#4FB3F0" stroke-opacity="${0.8 * opacity}" stroke-width="${main}"/>`;

const IMAGES = [
  {
    file: OG_IMAGE.path,
    title: "Stav nádrží",
    text: "Jak plné jsou dnes české přehrady",
    rivers: strokes(0.66, 0.96, 1.45),
    circles: latest.stations
      .flatMap((s) => (s.desktop ? [s.desktop] : []))
      .map(
        (c) =>
          `<circle cx="${c.x}" cy="${c.y}" r="${c.r}" fill="#3DB9F2" fill-opacity="0.4" stroke="#BDEBFF" stroke-opacity="0.9" stroke-width="1"/>`,
      ),
  },
  {
    // The rivers carry this one; the gauges are small, as there are several hundred.
    file: OG_IMAGE_RIVERS.path,
    title: "Stav řek",
    text: "Kolik vody teče v českých řekách",
    rivers: `<path d="${pathOf(detail.rivers.gauged)}" stroke="#4FB3F0" stroke-opacity="0.5" stroke-width="0.8"/>${strokes(1, 1.6, 2.8, 1.25)}`,
    circles: rivers.gauges.map(
      (g) =>
        `<circle cx="${g.x}" cy="${g.y}" r="2.6" fill="#0B1828" stroke="#BDEBFF" stroke-width="1.1"/>`,
    ),
  },
];

const html = (
  image: (typeof IMAGES)[number],
) => `<!doctype html><html lang="cs"><head><meta charset="utf-8"><style>
  ${fonts}
  html, body { margin: 0; width: 1200px; height: 630px; background: #050b16; overflow: hidden; }
  .map { position: absolute; right: 36px; bottom: 40px; width: 790px; }
  .text { position: absolute; left: 64px; top: 64px; width: 600px; color: #e8f1fb; }
  .brand { display: flex; align-items: center; gap: 22px; }
  h1 { margin: 0; font: 600 80px/1 Outfit; letter-spacing: -0.01em; }
  p { margin: 22px 0 0; font: 500 32px/1.3 Inter; color: #c9d8ea; }
  .url { position: absolute; left: 64px; bottom: 56px; font: 600 36px/1 Outfit; color: #7cc8f5; }
</style></head><body>
  <svg class="map" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="land" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0D1D30"/><stop offset="1" stop-color="#0A1727"/></linearGradient></defs>
    <path d="${geometry.border}" fill="url(#land)"/>
    <image href="${hillshade}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">${image.rivers}
    </g>
    <path d="${geometry.border}" fill="none" stroke="#3A6A98" stroke-opacity="0.7" stroke-width="1"/>
    ${image.circles.join("")}
  </svg>
  <div class="text">
    <div class="brand">
      <svg width="84" height="84" viewBox="0 0 34 34" aria-hidden="true">
        <circle cx="17" cy="17" r="16" fill="#0B1828" stroke="#3DB9F2" stroke-width="1.5"/>
        <path d="M5 19 C9 16.5 13 16.5 17 19 S25 21.5 29 19 L29 22 C28 27 23 31 17 31 C11 31 6 27 5 22 Z" fill="#3DB9F2"/>
        <path d="M5 19 C9 16.5 13 16.5 17 19 S25 21.5 29 19" fill="none" stroke="#BDEBFF" stroke-width="1.2"/>
      </svg>
      <h1>${image.title}</h1>
    </div>
    <p>${image.text}</p>
  </div>
  <div class="url">stavvody.cz</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: OG_SIZE });
for (const image of IMAGES) {
  await page.setContent(html(image), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ type: "png" });
  // A 256-colour palette keeps the file small; the dark gradients stay smooth with dithering.
  const out = await sharp(png).png({ palette: true, quality: 90, effort: 10 }).toBuffer();
  await writeFile(`public${image.file}`, out);
  console.log(`public${image.file}: ${out.length} bytes`);
}
await browser.close();
