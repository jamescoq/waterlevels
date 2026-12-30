import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MARK_BOX,
  placeLabels,
  type LabelMark,
  type MapLabel,
  type PlaceLabelsInput,
} from "./labels.ts";
import { minimumZooms } from "./placement.ts";
import type { MapGeometry } from "../../shared/geometry.ts";
import { RiverRegistrySchema } from "../../shared/rivers.ts";

const root = join(import.meta.dirname, "../../..");
const registry = RiverRegistrySchema.parse(
  JSON.parse(readFileSync(join(root, "registry/rivers.json"), "utf8")),
);
const geometry = JSON.parse(
  readFileSync(join(root, "public/map/geometry.json"), "utf8"),
) as MapGeometry;

const labelsOf = (input: PlaceLabelsInput) => placeLabels(input).labels;

/** The marks and cities a 1000 px wide map shows at `zoom`, centred on the frame point (cx, cy). */
function scene(zoom: number, cx = 440, cy = 252.7, selected: string | null = null) {
  const width = 1000;
  const height = (width * 505.4) / 880;
  const unit = width / 880;
  const zooms = minimumZooms(registry.gauges, unit, 28, 8);
  const screen = (p: { x: number; y: number }) => ({
    x: width / 2 + (p.x - cx) * unit * zoom,
    y: height / 2 + (p.y - cy) * unit * zoom,
  });
  const inside = (p: { x: number; y: number }) =>
    p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height;
  const marks: LabelMark[] = registry.gauges
    .filter((g, i) => zooms[i]! <= zoom || g.slug === selected)
    .map((g) => ({ ...screen(g), river: g.river, name: g.name, selected: g.slug === selected }))
    .filter(inside);
  const cities = geometry.cities.map((c) => ({ name: c.name, ...screen(c) }));
  return { width, height, zoom, marks, cities };
}

const overlap = (a: MapLabel, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const markBox = (m: LabelMark) => ({
  x: m.x - MARK_BOX / 2,
  y: m.y - MARK_BOX / 2,
  width: MARK_BOX,
  height: MARK_BOX,
});

// river-map spec, "Detail on zoom"
describe("placeLabels", () => {
  it("gives no name to a mark outside the chosen basin, and still keeps names off it", () => {
    const at = (x: number, name: string, unnamed: boolean): LabelMark => ({
      x,
      y: 100,
      river: name,
      name,
      selected: false,
      unnamed,
    });
    const labels = labelsOf({
      width: 400,
      height: 200,
      zoom: 1,
      marks: [at(100, "Odra", false), at(135, "Morava", true)],
      cities: [],
    });
    expect(labels.map((l) => l.text)).toEqual(["Odra"]);
    // To the left, because the unnamed mark stands on the right.
    expect(labels[0]!.x).toBeLessThan(100);
  });

  it.each([
    ["the whole country", scene(1)],
    ["the Šumava at 4×", scene(4, 200, 380)],
    ["the Jeseníky at 8×", scene(8, 640, 150)],
  ])("draws no name over a mark, another name or the map's edge: %s", (_, input) => {
    const labels = labelsOf(input);
    expect(labels.length).toBeGreaterThan(5);
    for (const [i, label] of labels.entries()) {
      expect(label.x).toBeGreaterThanOrEqual(0);
      expect(label.y).toBeGreaterThanOrEqual(0);
      expect(label.x + label.width).toBeLessThanOrEqual(input.width);
      expect(label.y + label.height).toBeLessThanOrEqual(input.height);
      for (const other of labels.slice(0, i)) expect(overlap(label, other), label.text).toBe(false);
      for (const mark of input.marks) expect(overlap(label, markBox(mark)), label.text).toBe(false);
    }
  });

  it("names each river once at wide views", () => {
    const labels = labelsOf(scene(1)).filter((l) => l.kind === "river");
    const names = labels.map((l) => l.text);
    expect(names.length).toBeGreaterThan(10);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain("Vltava");
    expect(labelsOf(scene(1)).some((l) => l.kind === "gauge")).toBe(false);
  });

  it("names the gauges from 3×", () => {
    const input = scene(4, 200, 380);
    const labels = labelsOf(input);
    const gauges = labels.filter((l) => l.kind === "gauge").map((l) => l.text);
    expect(labels.some((l) => l.kind === "river")).toBe(false);
    expect(gauges.length).toBeGreaterThan(5);
    for (const name of gauges) expect(input.marks.some((m) => m.name === name)).toBe(true);
    expect(labelsOf({ ...input, zoom: 2.9 }).some((l) => l.kind === "gauge")).toBe(false);
  });

  it("asks for the rivers' names only from 3×, and keeps the gauges' names off them", () => {
    const input = scene(4, 200, 380);
    const [first] = labelsOf(input).filter((l) => l.kind === "gauge");
    const nameRivers = () => [
      {
        id: 1,
        text: "Otava",
        weight: "tributary" as const,
        at: first!,
        path: null,
        boxes: [first!],
      },
    ];
    const { labels, rivers } = placeLabels({ ...input, nameRivers });
    expect(rivers.map((r) => r.text)).toEqual(["Otava"]);
    for (const label of labels) expect(overlap(label, first!), label.text).toBe(false);
    expect(placeLabels({ ...input, zoom: 2.9, nameRivers }).rivers).toEqual([]);
  });

  it("always names the selected gauge, as river and gauge, first", () => {
    for (const input of [
      scene(1, 440, 252.7, "sazava-kacov"),
      scene(8, 404, 262, "sazava-kacov"),
    ]) {
      const labels = labelsOf(input);
      expect(labels[0]).toMatchObject({ kind: "selected", text: "Sázava · Kácov" });
      expect(labels.filter((l) => l.kind === "selected")).toHaveLength(1);
      // Its own river or gauge name is not repeated next to it.
      expect(labels.some((l) => l.kind !== "selected" && l.text === "Kácov")).toBe(false);
    }
  });

  it("names the selected gauge even in a crowd and at the map's edge", () => {
    const crowd: LabelMark[] = [
      { x: 990, y: 300, river: "Morava", name: "Strážnice", selected: true },
      { x: 960, y: 300, river: "Morava", name: "Kroměříž", selected: false },
      { x: 990, y: 272, river: "Dyje", name: "Ladná", selected: false },
    ];
    const labels = labelsOf({ width: 1000, height: 574, zoom: 1, marks: crowd, cities: [] });
    const label = labels.find((l) => l.kind === "selected")!;
    expect(label.text).toBe("Morava · Strážnice");
    expect(label.x).toBeGreaterThanOrEqual(0);
    expect(label.x + label.width).toBeLessThanOrEqual(1000);
  });

  it("does not name a gauge without a river by the placeholder", () => {
    const marks: LabelMark[] = [
      { x: 500, y: 300, river: "Tok neuveden", name: "Šumperk náhon", selected: false },
    ];
    expect(labelsOf({ width: 1000, height: 574, zoom: 1, marks, cities: [] })).toEqual([]);
    const selected = labelsOf({
      width: 1000,
      height: 574,
      zoom: 1,
      marks: [{ ...marks[0]!, selected: true }],
      cities: [],
    });
    expect(selected[0]!.text).toBe("Šumperk náhon");
  });

  it("names six cities at wide views and more when zoomed in, giving way to marks", () => {
    const wide = labelsOf({ ...scene(1), marks: [] }).filter((l) => l.kind === "city");
    expect(wide.map((l) => l.text)).toEqual(geometry.cities.slice(0, 6).map((c) => c.name));
    const praha = scene(1).cities.find((c) => c.name === "Praha")!;
    const blocked = labelsOf({
      ...scene(1),
      marks: [
        { x: praha.x + 20, y: praha.y - 8, river: "Vltava", name: "A", selected: false },
        { x: praha.x - 20, y: praha.y - 8, river: "Vltava", name: "B", selected: false },
      ],
    });
    expect(blocked.some((l) => l.text === "Praha")).toBe(false);
    // The same positions, as if the whole country were still in view at 2×.
    const close = labelsOf({ ...scene(1), zoom: 2, marks: [] }).filter((l) => l.kind === "city");
    expect(close.length).toBeGreaterThan(6);
  });

  it("returns nothing for an empty map", () => {
    expect(labelsOf({ width: 1000, height: 574, zoom: 1, marks: [], cities: [] })).toEqual([]);
  });
});
