/**
 * Which names the reservoir map draws (station-map spec, "Labels"). The names of the largest
 * reservoirs and of the chosen one always show; cities give way to circles and to those names;
 * the other reservoirs are named where there is room once the map is zoomed in. Pure: positions
 * are screen pixels.
 */
export interface LabelCircle {
  id: string;
  name: string;
  x: number;
  y: number;
  r: number;
  /** Named whatever is around it. */
  forced: boolean;
  /** Width of the ring drawn around the circle, px. */
  ring?: number;
}

/** A reservoir's name: `x` is the middle of its box, `y` the top. */
export interface NamePlace {
  x: number;
  y: number;
  width: number;
}

export interface CityLabel {
  text: string;
  /** Top left corner of the name's box. */
  x: number;
  y: number;
  width: number;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const HEIGHT = 14;
/** A little generous, so two names never touch on a real screen. */
const textWidth = (text: string) => text.length * 6.4 + 4;
const touches = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const covers = (c: LabelCircle, box: Box) => {
  const nearX = Math.max(box.x, Math.min(c.x, box.x + box.width));
  const nearY = Math.max(box.y, Math.min(c.y, box.y + box.height));
  return Math.hypot(c.x - nearX, c.y - nearY) < c.r + 1;
};
/** Height of a reservoir's name, whose box has a little padding (.map-label). */
const NAME_HEIGHT = 16;
/** Between a circle and its name. */
const GAP = 5;

/**
 * A reservoir's name stands centred under its circle and whole inside the map: at the map's
 * bottom edge it moves up within the gap, or above the circle when that is not enough.
 */
export function namePlace(
  c: Omit<LabelCircle, "id" | "forced">,
  map: { width: number; height: number },
): NamePlace {
  const width = textWidth(c.name);
  const edge = c.r + (c.ring ?? 0);
  const under = c.y + edge + GAP;
  const lowest = map.height - NAME_HEIGHT;
  const y = under - lowest <= GAP ? Math.min(under, lowest) : c.y - edge - GAP - NAME_HEIGHT;
  const x = Math.max(width / 2, Math.min(c.x, map.width - width / 2));
  return { x, y, width };
}
const boxOf = ({ x, y, width }: NamePlace): Box => ({
  x: x - width / 2,
  y,
  width,
  height: NAME_HEIGHT,
});

export function placeStationLabels({
  width,
  height,
  circles,
  cities,
  fill,
}: {
  width: number;
  height: number;
  /** The circles drawn, the largest first. */
  circles: readonly LabelCircle[];
  cities: readonly { name: string; x: number; y: number }[];
  /** Also name the other reservoirs where their names fit. */
  fill: boolean;
}): { names: ReadonlyMap<string, NamePlace>; cities: CityLabel[] } {
  const names = new Map(
    circles.filter((c) => c.forced).map((c) => [c.id, namePlace(c, { width, height })]),
  );
  const taken = [...names.values()].map(boxOf);
  const free = (box: Box) =>
    box.x >= 0 &&
    box.y >= 0 &&
    box.x + box.width <= width &&
    box.y + box.height <= height &&
    !taken.some((other) => touches(box, other)) &&
    !circles.some((c) => covers(c, box));

  const placed: CityLabel[] = [];
  for (const city of cities) {
    const w = textWidth(city.name);
    const y = city.y - HEIGHT;
    const box = [
      { x: city.x + 5, y, width: w, height: HEIGHT },
      { x: city.x - 5 - w, y, width: w, height: HEIGHT },
    ].find(free);
    if (!box) continue;
    taken.push(box);
    placed.push({ text: city.name, x: box.x, y: box.y, width: w });
  }

  if (fill) {
    for (const circle of circles) {
      if (circle.forced) continue;
      const at = namePlace(circle, { width, height });
      const box = boxOf(at);
      if (!free(box)) continue;
      taken.push(box);
      names.set(circle.id, at);
    }
  }
  return { names, cities: placed };
}
