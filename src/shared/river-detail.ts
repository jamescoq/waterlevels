/**
 * public/map/rivers-detail.json: the river map's finer lines, loaded once the map is zoomed to
 * 2× (river-map spec, "Detail on zoom"). Same 880 px frame as geometry.json.
 */
export interface RiverDetail {
  schemaVersion: 1;
  width: number;
  height: number;
  /** SVG paths, one per weight. */
  rivers: {
    /** The three weights of geometry.json, simplified less. */
    main: string;
    tributary: string;
    feeder: string;
    /** Smaller rivers that have a gauge and are not in geometry.json. */
    gauged: string;
  };
}
