/**
 * Zoom and pan of both maps (map-controls spec, "Zoom and pan"): wheel, pinch, double click,
 * drag and the buttons, from the whole country to 8×. Positions are in the 880 px map frame.
 */
import { select } from "d3-selection";
import "d3-transition";
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from "d3-zoom";
import { useEffect, useRef, useState } from "preact/hooks";
import { MAP_FRAME } from "../../shared/areas.ts";

export const MAX_ZOOM = 8;
/** One press of "Přiblížit" or "Oddálit". */
const ZOOM_STEP = 1.8;
const ZOOM_STEP_MS = 250;

export interface Point {
  x: number;
  y: number;
}

const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * @param frameHeight height of the map's frame when it is 880 wide; more than the country's when
 *   the map should have room to pan
 * @param chosen the selected place: a resized map keeps it in view when it was
 */
export function useMapZoom(frameHeight: number, chosen: Point | null) {
  const element = useRef<HTMLDivElement>(null);
  const behavior = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const [width, setWidth] = useState(0);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });

  const height = (width * frameHeight) / MAP_FRAME.width;
  /** Screen px per unit of the frame at 1×. */
  const unit = width / MAP_FRAME.width;
  /** The country sits in the middle of a taller frame. */
  const offsetY = (frameHeight - MAP_FRAME.height) / 2;
  const { k } = view;

  // Zoom and pan: wheel, pinch, double click, drag. One finger scrolls the page until the map
  // is zoomed in.
  useEffect(() => {
    const node = element.current!;
    const z = zoom<HTMLDivElement, unknown>()
      .scaleExtent([1, MAX_ZOOM])
      // Double click and double tap: a jump under reduced motion.
      .duration(reducedMotion() ? 0 : ZOOM_STEP_MS)
      .filter((event: Event) => {
        if (event.type === "wheel") return true;
        if ("touches" in event) {
          return (event as TouchEvent).touches.length > 1 || zoomTransform(node).k > 1;
        }
        const mouse = event as MouseEvent;
        return !mouse.ctrlKey && !mouse.button;
      })
      .on("zoom", ({ transform }: { transform: ZoomTransform }) =>
        setView({ k: transform.k, x: transform.x, y: transform.y }),
      );
    behavior.current = z;
    select(node).call(z);

    // d3-zoom leaves the wheel to the page at either end of the zoom, so the page would jump
    // the moment the map is all the way in or out. A wheel that zooms the map therefore stays
    // the map's until the pointer leaves it. A visitor who only scrolls down past the map is
    // not held: at 1× a turn down that did not follow a zoom belongs to the page.
    let zooming = false;
    const keepPageStill = (event: WheelEvent) => {
      if (event.deltaY === 0) return;
      if (event.deltaY < 0 || event.ctrlKey || zoomTransform(node).k > 1) zooming = true;
      if (zooming) event.preventDefault();
    };
    const release = () => {
      zooming = false;
    };
    // Capturing: d3-zoom stops every wheel event it uses, so it must be seen before.
    node.addEventListener("wheel", keepPageStill, { passive: false, capture: true });
    node.addEventListener("pointerleave", release);
    return () => {
      select(node).on(".zoom", null);
      node.removeEventListener("wheel", keepPageStill, { capture: true });
      node.removeEventListener("pointerleave", release);
    };
  }, []);

  useEffect(() => {
    const node = element.current!;
    const measure = () => setWidth(node.clientWidth);
    measure();
    addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    return () => {
      removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, []);

  /** The nearest transform that keeps the frame's edge at or beyond the map's edge. */
  const constrained = (transform: ZoomTransform) =>
    behavior.current!.constrain()(
      transform,
      [
        [0, 0],
        [width, height],
      ],
      [
        [0, 0],
        [width, height],
      ],
    );
  const centredOn = (at: Point, scale: number) =>
    constrained(
      zoomIdentity
        .translate(width / 2 - scale * at.x * unit, height / 2 - scale * (at.y + offsetY) * unit)
        .scale(scale),
    );
  const go = (transform: ZoomTransform, animate = true) => {
    const map = select(element.current!);
    const z = behavior.current!;
    if (animate && !reducedMotion()) map.transition().duration(450).call(z.transform, transform);
    else map.call(z.transform, transform);
  };
  // A second press while the map still moves steps on from where the first one is heading.
  // Its end is the movement's own, not a time: a slow device draws the last frame late.
  const heading = useRef<{ k: number } | null>(null);
  const zoomBy = (factor: number) => {
    const map = select(element.current!);
    const z = behavior.current!;
    const from = heading.current?.k ?? zoomTransform(element.current!).k;
    const to = Math.min(MAX_ZOOM, Math.max(1, from * factor));
    if (reducedMotion()) {
      map.call(z.scaleTo, to);
    } else {
      const step = { k: to };
      heading.current = step;
      map
        .transition()
        .duration(ZOOM_STEP_MS)
        // Also when a drag, the wheel or another movement takes over; a later press has its own.
        .on("end.heading interrupt.heading cancel.heading", () => {
          if (heading.current === step) heading.current = null;
        })
        .call(z.scaleTo, to);
    }
  };

  // The map's size and frame: keep the same place in view when either changes. A phone turned
  // on its side changes both, and the frame's height can change in a render of its own.
  const sizedFor = useRef<{ width: number; height: number; unit: number; offsetY: number } | null>(
    null,
  );
  useEffect(() => {
    const z = behavior.current;
    const node = element.current;
    if (!z || !node || width === 0) return;
    const box: [[number, number], [number, number]] = [
      [0, 0],
      [width, height],
    ];
    z.extent(box).translateExtent(box);
    const was = sizedFor.current;
    sizedFor.current = { width, height, unit, offsetY };
    if (!was || (was.width === width && was.height === height)) return;
    const now = zoomTransform(node);
    /** Where a point of the frame stood on the old screen. */
    const stood = (p: Point) => ({
      x: now.x + now.k * p.x * was.unit,
      y: now.y + now.k * (p.y + was.offsetY) * was.unit,
    });
    // The selected place if it was in view, else the middle of the view.
    const at = chosen && stood(chosen);
    const keep =
      chosen && at && at.x >= 0 && at.x <= was.width && at.y >= 0 && at.y <= was.height
        ? chosen
        : {
            x: (was.width / 2 - now.x) / (now.k * was.unit),
            y: (was.height / 2 - now.y) / (now.k * was.unit) - was.offsetY,
          };
    select(node).call(z.transform, centredOn(keep, now.k));
  }, [width, height]);

  return {
    /** Goes on the map's element. */
    element,
    width,
    height,
    unit,
    offsetY,
    /** Zoom and the frame's shift on screen, px. */
    view,
    k,
    /** Where a place of the frame is on screen, px. */
    onScreen: (at: Point): Point => ({
      x: view.x + k * at.x * unit,
      y: view.y + k * (at.y + offsetY) * unit,
    }),
    /** Whether a point on screen lies in the map. */
    inside: (p: Point) => p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height,
    closer: () => zoomBy(ZOOM_STEP),
    away: () => zoomBy(1 / ZOOM_STEP),
    wholeCountry: () => go(zoomIdentity),
    /** Centres the map on a place, at `scale` or closer when the map already is. */
    moveTo: (at: Point, scale: number, animate = true) =>
      go(centredOn(at, Math.max(zoomTransform(element.current!).k, scale)), animate),
    /** Shows all the places, `margin` px from the map's edges. */
    fit: (places: readonly Point[], margin: number) => {
      if (places.length === 0 || width === 0) return;
      const xs = places.map((p) => p.x);
      const ys = places.map((p) => p.y);
      const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
      const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];
      const scale = Math.min(
        (width - 2 * margin) / ((maxX - minX) * unit || 1),
        (height - 2 * margin) / ((maxY - minY) * unit || 1),
      );
      go(
        centredOn(
          { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
          Math.min(MAX_ZOOM, Math.max(1, scale)),
        ),
      );
    },
  };
}

export type MapZoom = ReturnType<typeof useMapZoom>;
