import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { minimumZooms } from "./placement.ts";
import { RiverRegistrySchema } from "../../shared/rivers.ts";

const registry = RiverRegistrySchema.parse(
  JSON.parse(readFileSync(join(import.meta.dirname, "../../../registry/rivers.json"), "utf8")),
);

// river-map spec, "Which gauges are shown"
describe("minimumZooms", () => {
  it("shows the more important of two close gauges first and the other once they are apart", () => {
    const zooms = minimumZooms(
      [
        { x: 100, y: 100 },
        { x: 110, y: 100 },
      ],
      1,
      28,
      8,
    );
    expect(zooms[0]).toBe(1);
    expect(zooms[1]).toBeCloseTo(2.8, 5);
  });

  it("counts distances in screen pixels", () => {
    const points = [
      { x: 100, y: 100 },
      { x: 110, y: 100 },
    ];
    // On a map twice as wide the same two gauges are 20 px apart.
    expect(minimumZooms(points, 2, 28, 8)[1]).toBeCloseTo(1.4, 5);
    expect(minimumZooms(points, 3, 28, 8)).toEqual([1, 1]);
  });

  // Review focus 2: two gauges at the same place.
  it("never shows the second of two gauges at the same place, and does not hang", () => {
    const same = { x: 100, y: 100 };
    expect(minimumZooms([same, { ...same }], 1, 28, 8)).toEqual([1, Infinity]);
  });

  it("lets a gauge that never fits block nobody", () => {
    const zooms = minimumZooms(
      [
        { x: 100, y: 100 },
        { x: 101, y: 100 }, // 1 px from the first: fits only at 28×
        { x: 112, y: 100 }, // 11 px from the hidden one, 12 px from the first
      ],
      1,
      28,
      8,
    );
    expect(zooms[1]).toBe(Infinity);
    expect(zooms[2]).toBeCloseTo(28 / 12, 5);
  });

  it("returns nothing for nothing", () => {
    expect(minimumZooms([], 1, 28, 8)).toEqual([]);
  });

  describe.each([
    { width: 375, gap: 26 },
    { width: 1000, gap: 28 },
  ])("on the real registry at $width px", ({ width, gap }) => {
    const pxPerUnit = width / 880;
    const zooms = minimumZooms(registry.gauges, pxPerUnit, gap, 8);

    it.each([1, 2, 4, 8])("keeps the marks shown at %s× at least the gap apart", (zoom) => {
      const shown = registry.gauges.filter((_, i) => zooms[i]! <= zoom);
      let closest = Infinity;
      for (let i = 0; i < shown.length; i++) {
        for (let j = 0; j < i; j++) {
          const d = Math.hypot(shown[i]!.x - shown[j]!.x, shown[i]!.y - shown[j]!.y);
          closest = Math.min(closest, d * pxPerUnit * zoom);
        }
      }
      expect(shown.length).toBeGreaterThan(10);
      expect(closest).toBeGreaterThanOrEqual(gap - 1e-9);
    });

    it("shows the most important gauge at 1× and more gauges the closer the map is", () => {
      expect(zooms[0]).toBe(1);
      const counts = [1, 2, 4, 8].map((zoom) => zooms.filter((z) => z <= zoom).length);
      expect(counts).toEqual([...counts].sort((a, b) => a - b));
      expect(counts[3]).toBeGreaterThan(counts[0]! * 2);
    });
  });

  it("shows more paddling rivers on a phone at 1× than an order by flow alone would", () => {
    // The first 52 gauges of the registry are one per paddling river.
    const paddling = new Set(registry.gauges.slice(0, 52).map((g) => g.river));
    const riversShown = (gauges: typeof registry.gauges) => {
      const zooms = minimumZooms(gauges, 375 / 880, 26, 8);
      return new Set(
        gauges.filter((g, i) => zooms[i] === 1 && paddling.has(g.river)).map((g) => g.river),
      ).size;
    };
    const byFlow = [...registry.gauges].sort((a, b) => (b.meanFlow ?? -1) - (a.meanFlow ?? -1));
    expect(riversShown(registry.gauges)).toBeGreaterThanOrEqual(20);
    expect(riversShown(registry.gauges)).toBeGreaterThan(riversShown(byFlow) + 4);
  });
});
