/**
 * Renders the 1200×630 share image public/og.png (search-visibility spec, "Metadata and link
 * previews"): the map's relief, rivers and border with every station as a plain circle, the
 * site name and its address. Circles are one colour on purpose: the image is not updated
 * daily, so it must not suggest a day's state. Run after changing the map or the stations:
 *
 *   pnpm dev:data && pnpm og:build
 */
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import type { MapGeometry } from "../../src/shared/geometry.ts";
import { LatestSchema } from "../../src/shared/latest.ts";

/** Inlined, because a page made with setContent may not load file: URLs. */
const dataUrl = async (path: string, type: string) =>
  `data:${type};base64,${(await readFile(path)).toString("base64")}`;
const geometry = JSON.parse(await readFile("public/map/geometry.json", "utf8")) as MapGeometry;
const latest = LatestSchema.parse(JSON.parse(await readFile("public/data/latest.json", "utf8")));
const { width: W, height: H } = geometry;
const circles = latest.stations.flatMap((s) => (s.desktop ? [s.desktop] : []));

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

const html = `<!doctype html><html lang="cs"><head><meta charset="utf-8"><style>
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
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="${geometry.rivers.feeder}" stroke="#4FB3F0" stroke-opacity="0.45" stroke-width="0.66"/>
      <path d="${geometry.rivers.tributary}" stroke="#4FB3F0" stroke-opacity="0.62" stroke-width="0.96"/>
      <path d="${geometry.rivers.main}" stroke="#4FB3F0" stroke-opacity="0.8" stroke-width="1.45"/>
    </g>
    <path d="${geometry.border}" fill="none" stroke="#3A6A98" stroke-opacity="0.7" stroke-width="1"/>
    ${circles.map((c) => `<circle cx="${c.x}" cy="${c.y}" r="${c.r}" fill="#3DB9F2" fill-opacity="0.4" stroke="#BDEBFF" stroke-opacity="0.9" stroke-width="1"/>`).join("")}
  </svg>
  <div class="text">
    <div class="brand">
      <svg width="84" height="84" viewBox="0 0 34 34" aria-hidden="true">
        <circle cx="17" cy="17" r="16" fill="#0B1828" stroke="#3DB9F2" stroke-width="1.5"/>
        <path d="M5 19 C9 16.5 13 16.5 17 19 S25 21.5 29 19 L29 22 C28 27 23 31 17 31 C11 31 6 27 5 22 Z" fill="#3DB9F2"/>
        <path d="M5 19 C9 16.5 13 16.5 17 19 S25 21.5 29 19" fill="none" stroke="#BDEBFF" stroke-width="1.2"/>
      </svg>
      <h1>Stav nádrží</h1>
    </div>
    <p>Jak plné jsou dnes české přehrady</p>
  </div>
  <div class="url">stavvody.cz</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
const png = await page.screenshot({ type: "png" });
await browser.close();
// A 256-colour palette keeps the file small; the dark gradients stay smooth with dithering.
const out = await sharp(png).png({ palette: true, quality: 90, effort: 10 }).toBuffer();
await writeFile("public/og.png", out);
console.log(`public/og.png: ${out.length} bytes`);
