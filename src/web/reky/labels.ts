/**
 * Which names the river map draws, and where (river-map spec, "Detail on zoom"): the selected
 * gauge, then cities, then rivers at wide views; from 3× the rivers along their lines
 * (riverNames.ts) and then the gauges. A name is left out when its
 * box would touch a mark, another name or the map's edge. Pure: positions are screen pixels.
 */
import { touches, type Box, type RiverName } from "./riverNames.ts";
import { NO_RIVER_NAME } from "../../shared/pages.ts";

export interface LabelMark {
  /** Centre of the mark on screen. */
  x: number;
  y: number;
  river: string;
  name: string;
  selected: boolean;
  /** Drawn, but not named: a gauge outside the chosen basin. */
  unnamed?: boolean;
}

export interface MapLabel {
  kind: "selected" | "city" | "river" | "gauge";
  text: string;
  /** Top left corner of the name's box. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlaceLabelsInput {
  width: number;
  height: number;
  zoom: number;
  /** The marks drawn, the most important first. */
  marks: readonly LabelMark[];
  /** All cities, the largest first, with their place on screen. */
  cities: readonly { name: string; x: number; y: number }[];
  /** Names the rivers from 3×, where `free` says there is room. */
  nameRivers?: ((free: (box: Box) => boolean) => RiverName[]) | undefined;
}

/** Space a mark keeps free of names: its 16 px circle and a little air. */
export const MARK_BOX = 22;
const LABEL_HEIGHT = 14;
/** Width of a name in px; a little generous, so two names never touch on a real screen. */
const textWidth = (text: string, selected: boolean) =>
  Math.ceil(text.length * (selected ? 7.2 : 6.4)) + 4;
/** From this zoom marks carry the gauges' names, and rivers are named along their lines. */
export const GAUGE_NAMES_FROM_ZOOM = 3;
const CITIES_WIDE = 6;
const CITIES_CLOSE = 12;
const CLOSE_FROM_ZOOM = 2;

export function placeLabels(input: PlaceLabelsInput): { labels: MapLabel[]; rivers: RiverName[] } {
  const { width, height, zoom, marks, cities } = input;
  const markBoxes: Box[] = marks.map((m) => ({
    x: m.x - MARK_BOX / 2,
    y: m.y - MARK_BOX / 2,
    width: MARK_BOX,
    height: MARK_BOX,
  }));
  const labels: MapLabel[] = [];
  let riverBoxes: Box[] = [];
  const inMap = (box: Box) =>
    box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height;
  const free = (box: Box) =>
    inMap(box) &&
    !markBoxes.some((m) => touches(box, m)) &&
    !labels.some((l) => touches(box, l)) &&
    !riverBoxes.some((r) => touches(box, r));

  /** Boxes beside a point, in order of preference: right, left, above, below. */
  const around = (x: number, y: number, w: number, reach: number): Box[] => [
    { x: x + reach, y: y - LABEL_HEIGHT / 2, width: w, height: LABEL_HEIGHT },
    { x: x - reach - w, y: y - LABEL_HEIGHT / 2, width: w, height: LABEL_HEIGHT },
    { x: x - w / 2, y: y - reach - LABEL_HEIGHT, width: w, height: LABEL_HEIGHT },
    { x: x - w / 2, y: y + reach, width: w, height: LABEL_HEIGHT },
  ];
  const reach = MARK_BOX / 2 + 2;

  // The selected gauge is always named; in a crowd its name may lie over its neighbours.
  const chosen = marks.find((m) => m.selected);
  if (chosen) {
    const text = chosen.river === NO_RIVER_NAME ? chosen.name : `${chosen.river} · ${chosen.name}`;
    const w = Math.min(textWidth(text, true), width);
    const options = around(chosen.x, chosen.y, w, reach);
    const box = options.find(free) ?? options.find(inMap) ?? options[0]!;
    labels.push({
      kind: "selected",
      text,
      ...box,
      x: Math.min(Math.max(0, box.x), width - w),
      y: Math.min(Math.max(0, box.y), Math.max(0, height - LABEL_HEIGHT)),
    });
  }

  for (const city of cities.slice(0, zoom < CLOSE_FROM_ZOOM ? CITIES_WIDE : CITIES_CLOSE)) {
    const w = textWidth(city.name, false);
    const box = [
      { x: city.x + 6, y: city.y - LABEL_HEIGHT, width: w, height: LABEL_HEIGHT },
      { x: city.x - 6 - w, y: city.y - LABEL_HEIGHT, width: w, height: LABEL_HEIGHT },
    ].find(free);
    if (box) labels.push({ kind: "city", text: city.name, ...box });
  }

  // Before the gauges: a river has few places for its name, and a gauge's name is also in the list.
  const rivers = zoom < GAUGE_NAMES_FROM_ZOOM ? [] : (input.nameRivers?.(free) ?? []);
  riverBoxes = rivers.flatMap((r) => r.boxes);

  const named = new Set<string>(chosen ? [chosen.river] : []);
  for (const mark of marks) {
    if (mark.selected || mark.unnamed) continue;
    const kind = zoom < GAUGE_NAMES_FROM_ZOOM ? "river" : "gauge";
    if (kind === "river" && (mark.river === NO_RIVER_NAME || named.has(mark.river))) continue;
    const text = kind === "river" ? mark.river : mark.name;
    const box = around(mark.x, mark.y, textWidth(text, false), reach).slice(0, 2).find(free);
    if (!box) continue;
    // A river is named once, at the most important of its gauges where the name fits.
    named.add(mark.river);
    labels.push({ kind, text, ...box });
  }
  return { labels, rivers };
}
