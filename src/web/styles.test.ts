import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** WCAG contrast of two "#rrggbb" colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) =>
    [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** `top` at `share` over `under`, as color-mix(in srgb, …, transparent) paints it. */
const over = (top: string, share: number, under: string) =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.round(
        parseInt(top.slice(i, i + 2), 16) * share +
          parseInt(under.slice(i, i + 2), 16) * (1 - share),
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

const web = import.meta.dirname;
const css = readFileSync(join(web, "styles.css"), "utf8");
const tokens = new Map(
  [...css.matchAll(/(--[a-z0-9-]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\);/g)].map((m) => [
    m[1]!,
    { light: m[2]!, dark: m[3]! },
  ]),
);
const STATUSES = ["above-storage", "high", "medium", "low", "planned", "no-data", "level-only"];

describe.each(["light", "dark"] as const)("colours in the %s mode", (mode) => {
  const colour = (name: string) => tokens.get(name)![mode];

  it.each(["--bg-page", "--bg-map", "--bg-panel", "--bg-inset", "--bg-mainline"])(
    "keep text readable on %s",
    (background) => {
      for (const text of [
        "--text",
        "--text-strong",
        "--text-2",
        "--text-3",
        "--text-muted",
        "--text-label",
        "--link",
      ]) {
        expect(contrast(colour(text), colour(background)), text).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it.each(STATUSES)("keep the status %s readable as text and visible as a mark", (status) => {
    const panel = colour("--bg-panel");
    const mark = colour(`--status-${status}`);
    const text = colour(`--status-${status}-text`);
    expect(contrast(text, panel)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(text, over(mark, 0.14, panel))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(mark, colour("--bg-map"))).toBeGreaterThanOrEqual(3);
  });

  it.each(["low", "usual", "high", "none", "stale", "flood"])(
    "keep the river mark %s visible",
    (state) => {
      expect(contrast(colour(`--river-${state}`), colour("--bg-map"))).toBeGreaterThanOrEqual(3);
    },
  );
});

describe("colours", () => {
  it("have values of their own", () => {
    const circular = [...css.matchAll(/^\s*(--[a-z0-9-]+): (.*);$/gm)].filter((m) =>
      m[2]!.includes(`var(${m[1]!})`),
    );
    expect(circular.map((m) => m[0].trim())).toEqual([]);
  });

  it("are written once, as tokens with a light and a dark value", () => {
    const files = readdirSync(web, { recursive: true, encoding: "utf8" }).filter(
      (file) => /\.(css|tsx?|html)$/.test(file) && !file.includes(".test."),
    );
    const colours = /#[0-9a-f]{3,8}\b(?=["';,\s)])|rgba?\(/i;
    const found = files.flatMap((file) =>
      readFileSync(join(web, file), "utf8")
        .split("\n")
        .filter((line) => colours.test(line) && !line.includes("light-dark("))
        .map((line) => `${file}: ${line.trim()}`),
    );
    // The logo, the browser's bar and the select's arrow (a picture cannot read a token).
    expect(
      found.filter((line) => !/^(icons\.tsx|theme\.ts|metodika\/index\.html):/.test(line)),
    ).toEqual([]);
  });
});
