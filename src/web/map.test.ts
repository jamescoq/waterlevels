import { describe, expect, it } from "vitest";
import { circleOnMap } from "./map/circles.ts";
import { placeStationLabels, type LabelCircle } from "./map/stationLabels.ts";

const circle = (id: string, x: number, y: number, r: number, forced = false): LabelCircle => ({
  id,
  name: id,
  x,
  y,
  r,
  forced,
});
const place = (
  circles: LabelCircle[],
  more: Partial<Parameters<typeof placeStationLabels>[0]> = {},
) => placeStationLabels({ width: 880, height: 505, circles, cities: [], fill: false, ...more });
const praha = [{ name: "Praha", x: 100, y: 100 }];

describe("city names give way (station-map spec, Labels)", () => {
  it("stand to the right of the dot with nothing nearby", () => {
    const { cities } = place([circle("VD Daleko", 300, 300, 10)], { cities: praha });
    expect(cities).toHaveLength(1);
    expect(cities[0]!.x).toBeGreaterThan(100);
  });

  it("move to the left of the dot when a circle is in the way", () => {
    const { cities } = place([circle("VD Blízko", 120, 92, 9)], { cities: praha });
    expect(cities).toHaveLength(1);
    expect(cities[0]!.x + cities[0]!.width).toBeLessThan(100);
  });

  it("are left out when both sides are taken, by a circle or a name under one", () => {
    expect(
      place([circle("VD Blízko", 120, 92, 9), circle("VD Vlevo", 80, 92, 9)], { cities: praha })
        .cities,
    ).toEqual([]);
    // A 40 px circle just above: its name is drawn under it, across both sides of the dot.
    expect(
      place([circle("VD Velmi velká nádrž u Prahy", 100, 60, 20, true)], { cities: praha }).cities,
    ).toEqual([]);
  });

  it("do not cross the map's edge", () => {
    const { cities } = place([], { cities: [{ name: "Ostrava", x: 860, y: 100 }] });
    expect(cities[0]!.x + cities[0]!.width).toBeLessThanOrEqual(880);
  });
});

describe("names of reservoirs (station-map spec, Labels)", () => {
  it("show the forced ones alone in the wide view", () => {
    const { names } = place([circle("Velká", 200, 200, 20, true), circle("Malá", 400, 200, 9)]);
    expect([...names.keys()]).toEqual(["Velká"]);
  });

  it("add the others where they fit once the map is zoomed in, the larger first", () => {
    const circles = [
      circle("Velká", 200, 200, 20, true),
      circle("Střední", 400, 200, 12),
      // Stands where the name of Střední would.
      circle("Malá", 412, 221, 5),
      circle("Osamělá", 600, 300, 9),
    ];
    const { names } = place(circles, { fill: true });
    expect([...names.keys()].sort()).toEqual(["Malá", "Osamělá", "Velká"]);
    expect([
      ...place(
        circles.filter((c) => c.id !== "Malá"),
        { fill: true },
      ).names.keys(),
    ]).toContain("Střední");
  });

  it("stay whole inside the map, above the circle when there is no room under it", () => {
    const { names } = place([
      circle("Těsně u kraje", 200, 465, 24, true),
      circle("Přímo na kraji", 400, 480, 24, true),
      circle("VD Vlevo daleko", 10, 200, 9, true),
      circle("VD Vpravo daleko", 875, 200, 9, true),
    ]);
    // A few pixels short: moved up within the gap under the circle.
    expect(names.get("Těsně u kraje")!.y).toBeGreaterThanOrEqual(465 + 24);
    expect(names.get("Přímo na kraji")!.y + 16).toBeLessThanOrEqual(480 - 24);
    for (const { x, y, width } of names.values()) {
      expect(x - width / 2).toBeGreaterThanOrEqual(0);
      expect(x + width / 2).toBeLessThanOrEqual(880);
      expect(y + 16).toBeLessThanOrEqual(505);
    }
  });

  it("keep clear of the ring of a reservoir above its storage", () => {
    const ringed = { ...circle("Plná", 200, 200, 10, true), ring: 8 };
    expect(place([ringed]).names.get("Plná")!.y).toBe(200 + 10 + 8 + 5);
  });
});

describe("circles while zooming (station-map spec, Circles while zooming)", () => {
  const view = (k: number, x = 0, y = 0) => ({ k, x, y, unit: 1, offsetY: 0 });
  const dam = { place: { x: 100, y: 100 }, circle: { x: 110, y: 100, r: 9 }, frameWidth: 880 };

  it("stand where the layout put them at 1×, scaled with the map", () => {
    expect(circleOnMap(dam, view(1), 18)).toEqual({ x: 110, y: 100, r: 9 });
    expect(circleOnMap(dam, { ...view(1), unit: 0.5 }, 18)).toEqual({ x: 55, y: 50, r: 9 });
  });

  it("grow slowly and come close to the true place", () => {
    const at8 = circleOnMap(dam, view(8), 18);
    expect(at8.r).toBeGreaterThan(9);
    expect(at8.r).toBeLessThan(18);
    // 10 px beside the dam at 1×; at 8× under 20 px on a map eight times as large.
    expect(at8.x - 800).toBeGreaterThan(0);
    expect(at8.x - 800).toBeLessThan(20);
  });

  it("read the phone's layout in its own frame", () => {
    const phone = { ...dam, circle: { x: 45, y: 100 * (358 / 880), r: 5 }, frameWidth: 358 };
    const { x, r } = circleOnMap(phone, { ...view(1), unit: 358 / 880 }, 10);
    expect(x).toBeCloseTo(45);
    expect(r).toBeCloseTo(5);
  });

  it("never pull two separated circles together", () => {
    const other = { place: { x: 104, y: 100 }, circle: { x: 131, y: 100, r: 9 }, frameWidth: 880 };
    for (const k of [1, 1.5, 2, 4, 8]) {
      const a = circleOnMap(dam, view(k), 18);
      const b = circleOnMap(other, view(k), 18);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r);
    }
  });
});
