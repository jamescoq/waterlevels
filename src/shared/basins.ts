/**
 * public/map/basins.json: the outlines of the five areas of the river map's basin menu, loaded
 * when a visitor chooses one (river-map spec, "Chosen basin"). Same 880 px frame as geometry.json.
 */
import type { RiverArea } from "./rivers.ts";

export interface BasinShapes {
  schemaVersion: 1;
  width: number;
  height: number;
  /** One closed SVG path per area, clipped to the drawn border. */
  areas: Record<RiverArea, string>;
}
