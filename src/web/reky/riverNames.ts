/**
 * Where the zoomed river map writes the rivers' names (river-map spec, "Detail on zoom"): along
 * the river where it runs straight enough for the name, else level beside it. A long river is
 * named again further on, so a name is in view wherever the map is moved. Places are found on the
 * whole river, not on the part in view, so a name stays put while the map is panned. Pure.
 */
import type { NamedLine, RiverDetail } from "../../shared/river-detail.ts";

export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  width: number;
  height: number;
}

type Weight = keyof RiverDetail["rivers"];

/** One river, in the map's 880 px frame. */
export interface RiverLine {
  name: string;
  weight: Weight;
  stretches: { points: Point[]; bounds: Box }[];
}

export interface RiverName {
  text: string;
  weight: Weight;
  /** SVG path the name is written on, on screen; null for a name written level in `boxes[0]`. */
  path: string | null;
  /** What the name covers, on screen. */
  boxes: Box[];
}

const ORDER: readonly Weight[] = ["main", "tributary", "feeder", "gauged"];
/** Font sizes in px; the stylesheet has the same (.river-names). */
export const NAME_SIZE: Record<Weight, number> = {
  main: 13,
  tributary: 12,
  feeder: 11,
  gauged: 11,
};

/** Distance between the points a name is laid on, px. */
const STEP = 4;
/** Half the length the line is evened out over, in steps: letters must not follow every bend. */
const EVEN_OUT = 7;
/** Between two places tried for a name, in steps. */
const TRY_EVERY = 3;
/** Between the river and the letters' feet, px. */
const LIFT = 5;
/** The same river is named again no closer than this, px. */
const REPEAT_AFTER = 280;
/** Sharpest bend and all bends under a name, in radians: first the calm places, then any legible. */
const CALM = { bend: 0.65, total: 2.4 };
const LEGIBLE = { bend: 1.1, total: 4.5 };
/** Width of a name, a little generous. */
const textWidth = (text: string, size: number) => Math.ceil(text.length * size * 0.6) + 2;
/** The river under a name is longer than the name: on the inside of a bend the letters' line shrinks. */
const SPARE = 14;
/** Letters' height for a name beside its river, px. */
const LEVEL_HEIGHT = 14;
/**
 * A name beside its river must not be read as another river's: no other river runs under the name
 * or this close to it, nor this close to the place on its own river the name stands at, px.
 */
const CLEAR_OF_OTHERS = { name: 3, place: 14 };
/** A shorter piece of river in view is not named, px. */
const SHORTEST = 40;

/** The rivers of rivers-detail.json, the largest first. */
export function riverLines(rivers: RiverDetail["rivers"]): RiverLine[] {
  return ORDER.flatMap((weight) =>
    rivers[weight].map(({ name, d }: NamedLine) => ({
      // "Novohradka (Roudnský potok)": the second name is too long for the map.
      name: name.replace(/\s*\(.*\)$/, ""),
      weight,
      stretches: d
        .split("M")
        .filter((part) => part !== "")
        .map((part) => {
          const points = part.split("L").map((pair) => {
            const [x, y] = pair.trim().split(" ").map(Number);
            return { x: x!, y: y! };
          });
          return { points, bounds: boundsOf(points) };
        }),
    })),
  );
}

function boundsOf(points: readonly Point[]): Box {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Points STEP apart along the line. */
function evenly(points: readonly Point[]): Point[] {
  const out = [points[0]!];
  let left = STEP;
  for (let i = 1; i < points.length; i++) {
    let from = points[i - 1]!;
    const to = points[i]!;
    let length = Math.hypot(to.x - from.x, to.y - from.y);
    while (length >= left) {
      const t = left / length;
      from = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
      out.push(from);
      length -= left;
      left = STEP;
    }
    left -= length;
  }
  return out;
}

function evenedOut(points: readonly Point[]): Point[] {
  return points.map((_, i) => {
    const from = Math.max(0, i - EVEN_OUT);
    const to = Math.min(points.length - 1, i + EVEN_OUT);
    let [x, y] = [0, 0];
    for (let j = from; j <= to; j++) {
      x += points[j]!.x;
      y += points[j]!.y;
    }
    return { x: x / (to - from + 1), y: y / (to - from + 1) };
  });
}

interface Place {
  /** Lower is better: bends and steepness. */
  cost: number;
  middle: Point;
  /** The part of the river under the name, left to right, relative to the map's corner at 0, 0. */
  under: Point[];
}

/** Every place along a stretch where a name `length` px long can be read, the best first. */
function placesAlong(points: readonly Point[], length: number, limit: typeof CALM): Place[] {
  const steps = Math.ceil(length / STEP);
  const line = evenly(evenedOut(evenly(points)));
  const places: Place[] = [];
  for (let start = 0; start + steps < line.length; start += TRY_EVERY) {
    let total = 0;
    let sharpest = 0;
    for (let i = start + 4; i + 4 <= start + steps; i += 4) {
      const [a, b, c] = [line[i - 4]!, line[i]!, line[i + 4]!];
      let bend = Math.abs(Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x));
      if (bend > Math.PI) bend = 2 * Math.PI - bend;
      total += bend;
      sharpest = Math.max(sharpest, bend);
    }
    if (sharpest > limit.bend || total > limit.total) continue;
    const [first, last] = [line[start]!, line[start + steps]!];
    const steep = Math.atan2(Math.abs(last.y - first.y), Math.abs(last.x - first.x));
    const under = line.slice(start, start + steps + 1);
    if (first.x > last.x) under.reverse();
    places.push({ cost: total + steep * 0.4, middle: under[steps >> 1]!, under });
  }
  return places.sort((a, b) => a.cost - b.cost);
}

/** Moves the line to the side the letters stand on, and boxes in what they cover. */
function lettered(
  under: readonly Point[],
  size: number,
): { path: string; length: number; boxes: Box[] } {
  const boxes: Box[] = [];
  const feet = under.map((p, i) => {
    const a = under[Math.max(0, i - 3)]!;
    const b = under[Math.min(under.length - 1, i + 3)]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const up = { x: (b.y - a.y) / length, y: -(b.x - a.x) / length };
    if (i % 2 === 0) {
      const middle = LIFT + size / 3;
      boxes.push({
        x: p.x + up.x * middle - size / 2,
        y: p.y + up.y * middle - size / 2,
        width: size,
        height: size,
      });
    }
    return { x: p.x + up.x * LIFT, y: p.y + up.y * LIFT };
  });
  const length = feet
    .slice(1)
    .reduce((sum, p, i) => sum + Math.hypot(p.x - feet[i]!.x, p.y - feet[i]!.y), 0);
  return {
    length,
    path: `M${feet.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}`,
    boxes,
  };
}

const CELL = 40;

function cellsOf(
  rivers: readonly RiverLine[],
  { width, height, scale, corner }: Pick<PlaceNamesInput, "width" | "height" | "scale" | "corner">,
) {
  const cells = new Map<string, { at: Point; river: number }[]>();
  const map = { x: 0, y: 0, width, height };
  const place = (p: Point) => ({ x: p.x * scale + corner.x, y: p.y * scale + corner.y });
  rivers.forEach(({ stretches }, river) => {
    for (const { points, bounds } of stretches) {
      const { x, y } = place(bounds);
      const box = { x, y, width: bounds.width * scale, height: bounds.height * scale };
      if (!touches(box, map)) continue;
      for (const at of evenly(points.map(place))) {
        if (at.x < 0 || at.y < 0 || at.x > width || at.y > height) continue;
        const key = `${Math.floor(at.x / CELL)} ${Math.floor(at.y / CELL)}`;
        const cell = cells.get(key);
        if (cell) cell.push({ at, river });
        else cells.set(key, [{ at, river }]);
      }
    }
  });
  return cells;
}

export interface PlaceNamesInput {
  /** The largest first. */
  rivers: readonly RiverLine[];
  width: number;
  height: number;
  /** Screen px per unit of the frame, and where the frame's corner is on screen. */
  scale: number;
  corner: Point;
  /** Whether a box is inside the map and touches nothing drawn so far. */
  free: (box: Box) => boolean;
  /** A river is named only where this holds, in the frame: inside the chosen basin. */
  within?: ((at: Point) => boolean) | undefined;
}

/**
 * Remembers the places found along each stretch for the last scale, so panning does not look for
 * them again.
 */
export function riverNamer() {
  let scaleKept = NaN;
  let kept = new Map<string, Place[]>();

  return ({ rivers, width, height, scale, corner, free, within }: PlaceNamesInput): RiverName[] => {
    if (scale !== scaleKept) {
      scaleKept = scale;
      kept = new Map();
    }
    const names: RiverName[] = [];
    const taken: Box[] = [];
    const fits = (box: Box) => free(box) && !taken.some((other) => touches(box, other));
    /** Middles of the names written so far, by name: two rivers of one name keep apart too. */
    const middles = new Map<string, Point[]>();
    const allowed = (text: string, at: Point) =>
      !(middles.get(text) ?? []).some((p) => Math.hypot(p.x - at.x, p.y - at.y) < REPEAT_AFTER) &&
      (!within || within({ x: (at.x - corner.x) / scale, y: (at.y - corner.y) / scale }));
    const add = (name: RiverName, at: Point) => {
      names.push(name);
      taken.push(...name.boxes);
      middles.set(name.text, [...(middles.get(name.text) ?? []), at]);
    };

    /** Points of the rivers in view by squares of CELL px, made when a name first needs them. */
    let cells: Map<string, { at: Point; river: number }[]> | null = null;
    const otherIn = (box: Box, river: number) => {
      cells ??= cellsOf(rivers, { width, height, scale, corner });
      const [right, bottom] = [box.x + box.width, box.y + box.height];
      for (let cx = Math.floor(box.x / CELL); cx <= right / CELL; cx++) {
        for (let cy = Math.floor(box.y / CELL); cy <= bottom / CELL; cy++) {
          for (const { at, river: other } of cells.get(`${cx} ${cy}`) ?? []) {
            if (other === river) continue;
            if (at.x > box.x && at.x < right && at.y > box.y && at.y < bottom) return true;
          }
        }
      }
      return false;
    };

    rivers.forEach(({ name: text, weight, stretches }, river) => {
      const size = NAME_SIZE[weight];
      const letters = textWidth(text, size);
      const length = letters + SPARE;
      const inView = stretches.flatMap((stretch, i) => {
        const { x, y, width: w, height: h } = stretch.bounds;
        const seen = touches(
          { x: corner.x + x * scale, y: corner.y + y * scale, width: w * scale, height: h * scale },
          { x: 0, y: 0, width, height },
        );
        return seen ? [{ ...stretch, key: `${river} ${i}` }] : [];
      });
      if (inView.length === 0) return;
      const before = names.length;

      for (const [pass, limit] of [CALM, LEGIBLE].entries()) {
        if (names.length > before) break;
        for (const { points, key } of inView) {
          const id = `${key} ${pass}`;
          let places = kept.get(id);
          if (!places) {
            const scaled = points.map((p) => ({ x: p.x * scale, y: p.y * scale }));
            places = placesAlong(scaled, length, limit);
            kept.set(id, places);
          }
          for (const { middle, under } of places) {
            const at = { x: middle.x + corner.x, y: middle.y + corner.y };
            if (at.x < 0 || at.y < 0 || at.x > width || at.y > height || !allowed(text, at)) {
              continue;
            }
            const {
              path,
              length: room,
              boxes,
            } = lettered(
              under.map((p) => ({ x: p.x + corner.x, y: p.y + corner.y })),
              size,
            );
            if (room >= letters && boxes.every(fits)) add({ text, weight, path, boxes }, at);
          }
        }
      }
      if (names.length > before) return;

      // Nowhere along the river: level beside it, once, as near the middle of the view as it goes.
      const w = letters + 4;
      const seen = inView
        .flatMap(({ points }) =>
          evenly(points.map((p) => ({ x: p.x * scale + corner.x, y: p.y * scale + corner.y }))),
        )
        .filter((p) => p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height);
      if (seen.length * STEP < SHORTEST) return;
      const tried = seen
        .filter((_, i) => i % TRY_EVERY === 0)
        .sort(
          (a, b) =>
            Math.hypot(a.x - width / 2, a.y - height / 2) -
            Math.hypot(b.x - width / 2, b.y - height / 2),
        );
      for (const at of tried) {
        if (!allowed(text, at)) continue;
        const { name: aside, place } = CLEAR_OF_OTHERS;
        if (
          otherIn({ x: at.x - place, y: at.y - place, width: 2 * place, height: 2 * place }, river)
        )
          continue;
        const y = at.y - LEVEL_HEIGHT / 2;
        const box = [
          { x: at.x + LIFT, y, width: w, height: LEVEL_HEIGHT },
          { x: at.x - LIFT - w, y, width: w, height: LEVEL_HEIGHT },
        ].find(
          (b) =>
            fits(b) &&
            !otherIn(
              {
                x: b.x - aside,
                y: b.y - aside,
                width: b.width + 2 * aside,
                height: b.height + 2 * aside,
              },
              river,
            ),
        );
        if (!box) continue;
        add({ text, weight, path: null, boxes: [box] }, at);
        return;
      }
    });
    return names;
  };
}

export const touches = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Whether a point lies in an outline of basins.json, an SVG path of closed rings. */
export function outlineTest(d: string): (at: Point) => boolean {
  const rings = d
    .split("M")
    .filter((part) => part !== "")
    .map((part) =>
      part
        .replace(/Z\s*$/, "")
        .split("L")
        .map((pair) => pair.trim().split(" ").map(Number) as [number, number]),
    );
  return ({ x, y }) => {
    let inside = false;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [[x1, y1], [x2, y2]] = [ring[i]!, ring[j]!];
        if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
      }
    }
    return inside;
  };
}
