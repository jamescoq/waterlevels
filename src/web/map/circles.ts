/**
 * Where a reservoir's circle stands on the zoomed map (station-map spec, "Circles while
 * zooming"). The layout moves neighbouring circles apart by a few pixels at 1×; that push stays
 * a matter of pixels while the map grows, so the circles come close to their true places.
 */
import { MAP_FRAME } from "../../shared/areas.ts";

export interface CirclePlace {
  /** True place in the 880 px map frame. */
  place: { x: number; y: number };
  /** Laid-out circle in the frame of the layout it belongs to, desktop or phone. */
  circle: { x: number; y: number; r: number };
  /** Width of that frame, px. */
  frameWidth: number;
}

export interface MapView {
  k: number;
  x: number;
  y: number;
  /** Screen px per unit of the 880 px frame at 1×. */
  unit: number;
  /** Units the country stands below the frame's top. */
  offsetY: number;
}

/** Circles grow much less than the map does: 1.9× at 8×. */
export const circleGrowth = (k: number) => k ** 0.3;

/** The circle on screen, px. */
export function circleOnMap(
  { place, circle, frameWidth }: CirclePlace,
  { k, x, y, unit, offsetY }: MapView,
  minDiameter: number,
): { x: number; y: number; r: number } {
  const growth = circleGrowth(k);
  /** Screen px per px of the layout's frame. */
  const scale = (unit * MAP_FRAME.width) / frameWidth;
  return {
    x: x + k * place.x * unit + growth * (circle.x * scale - place.x * unit),
    y: y + k * (place.y + offsetY) * unit + growth * (circle.y * scale - place.y * unit),
    r: Math.max(minDiameter / 2, circle.r * scale) * growth,
  };
}
