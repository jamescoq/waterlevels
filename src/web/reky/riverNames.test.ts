import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { outlineTest, riverLines, riverNamer, touches, type Box } from "./riverNames.ts";
import type { BasinShapes } from "../../shared/basins.ts";
import type { RiverDetail } from "../../shared/river-detail.ts";

const map = (file: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, "../../../public/map", file), "utf8"));
const lines = riverLines((map("rivers-detail.json") as RiverDetail).rivers);

const SIZE = { width: 800, height: 460 };
/** Names in an 800 px wide map centred on the frame's point (x, y). */
function named(
  at: { x: number; y: number; zoom: number },
  over: Partial<Parameters<ReturnType<typeof riverNamer>>[0]> = {},
  namer = riverNamer(),
) {
  const scale = (SIZE.width / 880) * at.zoom;
  return namer({
    rivers: lines,
    ...SIZE,
    scale,
    corner: { x: SIZE.width / 2 - at.x * scale, y: SIZE.height / 2 - at.y * scale },
    free: (b: Box) =>
      b.x >= 0 && b.y >= 0 && b.x + b.width <= SIZE.width && b.y + b.height <= SIZE.height,
    ...over,
  });
}
const texts = (names: ReturnType<typeof named>) => names.map((n) => n.text);
/** Hradec Králové. */
const HRADEC = { x: 482.6, y: 180.5 };

/** One river made for a test, at a scale of 1. */
const one = (d: string, name = "Labe") =>
  riverLines({ main: [{ name, d }], tributary: [], feeder: [], gauged: [] });
const plain = { x: 440, y: 253, zoom: 1.1 };

// river-map spec, "Detail on zoom"
describe("names along the rivers", () => {
  it.each([3, 4, 6, 8])("names the Labe and the Orlice around Hradec Králové at %d×", (zoom) => {
    const names = texts(named({ ...HRADEC, zoom }));
    expect(names).toContain("Labe");
    expect(names).toContain("Orlice");
  });

  it("puts no two names over each other and none over the edge", () => {
    for (const zoom of [3, 5, 8]) {
      const names = named({ ...HRADEC, zoom });
      names.forEach((name, i) => {
        for (const other of names.slice(0, i))
          expect(
            name.boxes.some((a) => other.boxes.some((b) => touches(a, b))),
            `${name.text}, ${other.text}`,
          ).toBe(false);
      });
    }
  });

  it("keeps a name in its place on the river while the map is panned", () => {
    const namer = riverNamer();
    const zoom = 5;
    const scale = (SIZE.width / 880) * zoom;
    const inFrame = (at: typeof HRADEC) =>
      named({ ...at, zoom }, {}, namer)
        .filter((n) => n.text === "Labe" && n.path !== null)
        .map((n) => ((n.boxes[0]!.x - SIZE.width / 2) / scale + at.x).toFixed(3));
    const before = inFrame(HRADEC);
    const after = inFrame({ x: HRADEC.x + 1, y: HRADEC.y + 1 });
    expect(before.length).toBeGreaterThan(0);
    expect(after.some((x) => before.includes(x))).toBe(true);
  });

  /** Where a name stands on its river, in the frame. */
  const onRiver = (at: { x: number; y: number; zoom: number }, names: ReturnType<typeof named>) => {
    const scale = (SIZE.width / 880) * at.zoom;
    return new Map(
      names.map((n) => [
        n.id,
        [(n.at.x - SIZE.width / 2) / scale + at.x, (n.at.y - SIZE.height / 2) / scale + at.y],
      ]),
    );
  };

  it("only takes the names along while the map is zoomed, and drops those that collide", () => {
    for (const to of [3.2, 7]) {
      const namer = riverNamer();
      const from = { ...HRADEC, zoom: 5 };
      let last = named(from, {}, namer);
      const start = onRiver(from, last);
      for (let step = 1; step <= 10; step++) {
        const view = { ...HRADEC, zoom: 5 + ((to - 5) * step) / 10 };
        const names = named(view, { moving: true }, namer);
        const ids = last.map((n) => n.id);
        // No name appears, and each stays at its place on the river with its shape.
        for (const name of names) {
          expect(ids).toContain(name.id);
          expect(name.path).toBe(last.find((n) => n.id === name.id)!.path);
        }
        for (const [id, [x, y]] of onRiver(view, names)) {
          expect(x).toBeCloseTo(start.get(id)![0]!, 6);
          expect(y).toBeCloseTo(start.get(id)![1]!, 6);
        }
        names.forEach((name, i) =>
          names
            .slice(0, i)
            .forEach((other) =>
              expect(name.boxes.some((a) => other.boxes.some((b) => touches(a, b)))).toBe(false),
            ),
        );
        last = names;
      }
      expect(last.length).toBeGreaterThan(3);
    }
  });

  it("keeps names where they were when the map stops after a small movement", () => {
    const namer = riverNamer();
    const from = { ...HRADEC, zoom: 5 };
    const to = { x: HRADEC.x + 3, y: HRADEC.y + 2, zoom: 5.2 };
    const before = onRiver(from, named(from, {}, namer));
    named(to, { moving: true }, namer);
    const after = onRiver(to, named(to, {}, namer));
    const stayed = [...before].filter(([id]) => after.has(id));
    expect(stayed.length).toBeGreaterThan(before.size * 0.7);
  });

  it("names a long straight river more than once, apart from each other", () => {
    const names = named(plain, { rivers: one("M0 253L880 253") });
    expect(names.length).toBeGreaterThan(1);
    const xs = names.map((n) => n.boxes[0]!.x).sort((a, b) => a - b);
    xs.slice(1).forEach((x, i) => expect(x - xs[i]!).toBeGreaterThanOrEqual(279));
  });

  it("writes a name from left to right on a river that flows to the left", () => {
    const [name] = named(plain, { rivers: one("M880 253L0 253") });
    const xs = [...name!.path!.matchAll(/[ML](-?[\d.]+)/g)].map((m) => Number(m[1]));
    expect(xs.at(-1)!).toBeGreaterThan(xs[0]!);
  });

  it("writes the name level beside a river too short to carry it", () => {
    const names = named(plain, { rivers: one("M440 225L440 280", "Bystřice u Hradce Králové") });
    expect(names).toHaveLength(1);
    expect(names[0]!.path).toBeNull();
  });

  it("does not write a name beside its river where it could be read as another river's", () => {
    // A short river between two long ones, 30 px from each.
    const rivers = riverLines({
      main: [
        { name: "Vlevo", d: "M410 100L410 400" },
        { name: "Vpravo", d: "M470 100L470 400" },
      ],
      tributary: [],
      feeder: [],
      gauged: [{ name: "Divoká Orlice", d: "M440 225L440 280" }],
    });
    expect(texts(named(plain, { rivers }))).not.toContain("Divoká Orlice");
  });

  it("leaves a river without a name where there is no room", () => {
    expect(named(plain, { rivers: one("M0 253L880 253"), free: () => false })).toEqual([]);
  });

  it("names only the rivers of the chosen basin", () => {
    const { areas } = map("basins.json") as BasinShapes;
    const names = texts(named({ ...HRADEC, zoom: 4 }, { within: outlineTest(areas.moravy) }));
    expect(names).not.toContain("Labe");
    expect(texts(named({ ...HRADEC, zoom: 4 }, { within: outlineTest(areas.labe) }))).toContain(
      "Labe",
    );
  });
});
