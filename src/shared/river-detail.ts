/**
 * public/map/rivers-detail.json: the river map's finer lines, loaded once the map is zoomed to
 * 2× (river-map spec, "Detail on zoom"). Same 880 px frame as geometry.json.
 */
export interface NamedLine {
  /** As OpenStreetMap names the river; two rivers of one name are two entries. */
  name: string;
  /** SVG path, one subpath per unbroken stretch. */
  d: string;
}

export interface RiverDetail {
  schemaVersion: 2;
  width: number;
  height: number;
  /** The rivers by weight. */
  rivers: {
    /** The three weights of geometry.json, simplified less. */
    main: NamedLine[];
    tributary: NamedLine[];
    feeder: NamedLine[];
    /** Smaller rivers that have a gauge and are not in geometry.json. */
    gauged: NamedLine[];
  };
}

/** One SVG path of all the lines. */
export const pathOf = (lines: readonly NamedLine[]) => lines.map((line) => line.d).join("");
