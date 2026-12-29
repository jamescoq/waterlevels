/**
 * The river map (river-map spec): the reservoir map's border, relief and rivers, zoomable from
 * the whole country to 8×, with one mark per gauge as a button over the drawing. Which gauges
 * are shown at which zoom comes from placement.ts, so marks never overlap.
 */
import { select } from "d3-selection";
import "d3-transition";
import { zoom, zoomIdentity, zoomTransform, type ZoomBehavior, type ZoomTransform } from "d3-zoom";
import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { placeLabels } from "./labels.ts";
import { Mark } from "./Mark.tsx";
import { minimumZooms } from "./placement.ts";
import { AREA_LABEL, gaugeAria, matchesFilter, type RiverFilter, type ViewGauge } from "./view.ts";
import { NBSP } from "../format.ts";
import type { BasinShapes } from "../../shared/basins.ts";
import type { MapGeometry } from "../../shared/geometry.ts";
import type { RiverDetail } from "../../shared/river-detail.ts";
import { RIVER_AREAS, RIVER_FRAME, type RiverArea } from "../../shared/rivers.ts";

export const MAX_ZOOM = 8;
/** The finer river lines are loaded and drawn from this zoom. */
export const DETAIL_FROM_ZOOM = 2;
/** Gauge names replace river names from this zoom. */
export const GAUGE_NAMES_FROM_ZOOM = 3;
/** One press of "Přiblížit" or "Oddálit". */
const ZOOM_STEP = 1.8;
const ZOOM_STEP_MS = 250;
/** A gauge chosen in the list is shown at least this close. */
const SELECT_ZOOM = 4;
/** Smallest distance between two marks' centres, in px; the narrower one below 600 px of map. */
const MARK_GAP = 28;
const NARROW_MARK_GAP = 26;
const NARROW_MAP = 600;
/** On phones the frame is taller than the country, so a zoomed map has room to pan. */
const PHONE_FRAME_HEIGHT = 690;

export interface MapFocus {
  slug: string;
  /** Grows with every request, so the same gauge can be asked for again. */
  seq: number;
  animate: boolean;
}

export interface RiverMapProps {
  phone: boolean;
  /** All gauges, the most important first. */
  gauges: ViewGauge[];
  filter: RiverFilter | null;
  selected: string | null;
  /** Moves the map to this gauge. */
  focus: MapFocus | null;
  onSelect: (slug: string) => void;
  /** The gauges inside the map's view, whenever that set changes. */
  onInView: (slugs: ReadonlySet<string>) => void;
  /** Legend and credit, under the map. */
  children?: ComponentChildren;
}

const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function RiverMap({
  phone,
  gauges,
  filter,
  selected,
  focus,
  onSelect,
  onInView,
  children,
}: RiverMapProps) {
  const element = useRef<HTMLDivElement>(null);
  const behavior = useRef<ZoomBehavior<HTMLDivElement, unknown> | null>(null);
  const [width, setWidth] = useState(0);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const [geometry, setGeometry] = useState<MapGeometry | null>(null);
  const [detail, setDetail] = useState<RiverDetail | null>(null);
  /** The basin chosen in the menu, outlined on the map. */
  const [area, setArea] = useState<RiverArea | null>(null);
  const [basins, setBasins] = useState<BasinShapes | null>(null);

  const frameHeight = phone ? PHONE_FRAME_HEIGHT : RIVER_FRAME.height;
  const height = (width * frameHeight) / RIVER_FRAME.width;
  /** Screen px per unit of the frame at 1×. */
  const unit = width / RIVER_FRAME.width;
  /** The country sits in the middle of a taller frame. */
  const offsetY = (frameHeight - RIVER_FRAME.height) / 2;
  const { k } = view;

  useEffect(() => {
    fetch(`/map/geometry.json?v=${__BUILD_ID__}`)
      .then((r) => (r.ok ? (r.json() as Promise<MapGeometry>) : null))
      .then(setGeometry, () => setGeometry(null));
  }, []);

  const wantDetail = k >= DETAIL_FROM_ZOOM;
  useEffect(() => {
    if (!wantDetail) return;
    fetch(`/map/rivers-detail.json?v=${__BUILD_ID__}`)
      .then((r) => (r.ok ? (r.json() as Promise<RiverDetail>) : null))
      .then(
        (file) => setDetail(file?.rivers ? file : null),
        () => setDetail(null),
      );
  }, [wantDetail]);

  // The basins' outlines, once one is chosen. Without them the marks are still told apart.
  const wantBasins = area !== null && basins === null;
  useEffect(() => {
    if (!wantBasins) return;
    fetch(`/map/basins.json?v=${__BUILD_ID__}`)
      .then((r) => (r.ok ? (r.json() as Promise<BasinShapes>) : null))
      .then(
        (file) => setBasins(file?.areas ? file : null),
        () => setBasins(null),
      );
  }, [wantBasins]);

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
  const centredOn = (x: number, y: number, scale: number) =>
    constrained(
      zoomIdentity
        .translate(width / 2 - scale * x * unit, height / 2 - scale * (y + offsetY) * unit)
        .scale(scale),
    );
  const go = (transform: ZoomTransform, animate = true) => {
    const map = select(element.current!);
    const z = behavior.current!;
    if (animate && !reducedMotion()) map.transition().duration(450).call(z.transform, transform);
    else map.call(z.transform, transform);
  };
  // A second press while the map still moves steps on from where the first one is heading.
  const heading = useRef<{ k: number; until: number } | null>(null);
  const zoomBy = (factor: number) => {
    const map = select(element.current!);
    const z = behavior.current!;
    const now = performance.now();
    const from = heading.current && now < heading.current.until ? heading.current.k : k;
    const to = Math.min(MAX_ZOOM, Math.max(1, from * factor));
    if (reducedMotion()) {
      map.call(z.scaleTo, to);
    } else {
      heading.current = { k: to, until: now + ZOOM_STEP_MS };
      map.transition().duration(ZOOM_STEP_MS).call(z.scaleTo, to);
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
    const stood = (p: { x: number; y: number }) => ({
      x: now.x + now.k * p.x * was.unit,
      y: now.y + now.k * (p.y + was.offsetY) * was.unit,
    });
    // The selected gauge if it was in view, else the middle of the view.
    const chosen = selected === null ? undefined : gauges.find((g) => g.slug === selected);
    const at = chosen && stood(chosen);
    const keep =
      chosen && at && at.x >= 0 && at.x <= was.width && at.y >= 0 && at.y <= was.height
        ? chosen
        : {
            x: (was.width / 2 - now.x) / (now.k * was.unit),
            y: (was.height / 2 - now.y) / (now.k * was.unit) - was.offsetY,
          };
    select(node).call(z.transform, centredOn(keep.x, keep.y, now.k));
  }, [width, height]);

  // Only the gauges of the active filter compete for space.
  const candidates = useMemo(
    () => gauges.filter((g) => matchesFilter(g, filter)),
    [gauges, filter],
  );
  const gap = width < NARROW_MAP ? NARROW_MARK_GAP : MARK_GAP;
  const zooms = useMemo(
    () => (unit > 0 ? minimumZooms(candidates, unit, gap, MAX_ZOOM) : []),
    [candidates, unit, gap],
  );

  // Move to the gauge asked for, once the map knows its size.
  const focused = useRef(0);
  useEffect(() => {
    if (!focus || width === 0 || focused.current === focus.seq) return;
    focused.current = focus.seq;
    const gauge = gauges.find((g) => g.slug === focus.slug);
    if (!gauge) return;
    // A gauge asked for elsewhere would stand in the dimmed part of the map.
    if (gauge.area !== area) setArea(null);
    const needs = zooms[candidates.indexOf(gauge)] ?? Infinity;
    const scale = Math.max(
      zoomTransform(element.current!).k,
      Math.min(MAX_ZOOM, Math.max(SELECT_ZOOM, needs)),
    );
    go(centredOn(gauge.x, gauge.y, scale), focus.animate);
  });

  const onScreen = (g: { x: number; y: number }) => ({
    x: view.x + k * g.x * unit,
    y: view.y + k * (g.y + offsetY) * unit,
  });
  const inside = (p: { x: number; y: number }) =>
    p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height;

  const marks: { gauge: ViewGauge; x: number; y: number }[] = [];
  let matching = 0;
  let shown = 0;
  if (width > 0) {
    candidates.forEach((gauge, i) => {
      const p = onScreen(gauge);
      if (!inside(p)) return;
      matching += 1;
      // The selected gauge is shown at every zoom, also where it would not fit.
      if (zooms[i]! <= k * (1 + 1e-9) || gauge.slug === selected) {
        shown += 1;
        marks.push({ gauge, ...p });
      }
    });
    const chosen = selected === null ? undefined : gauges.find((g) => g.slug === selected);
    if (chosen && !matchesFilter(chosen, filter)) {
      const p = onScreen(chosen);
      if (inside(p)) marks.push({ gauge: chosen, ...p });
    }
    // The selected gauge is drawn even where it does not fit; its neighbours then give way,
    // so that no two marks overlap. They stay in the list and in the count of the view.
    const forced = marks.find((m) => m.gauge.slug === selected);
    if (forced) {
      for (let i = marks.length - 1; i >= 0; i--) {
        const m = marks[i]!;
        if (m !== forced && Math.hypot(m.x - forced.x, m.y - forced.y) < gap - 1e-6) {
          marks.splice(i, 1);
          shown -= 1;
        }
      }
    }
  }

  const inViewKey =
    width > 0
      ? gauges
          .filter((g) => inside(onScreen(g)))
          .map((g) => g.slug)
          .join(" ")
      : null;
  useEffect(() => {
    if (inViewKey !== null) onInView(new Set(inViewKey === "" ? [] : inViewKey.split(" ")));
  }, [inViewKey, onInView]);

  const count =
    width === 0
      ? ""
      : matching === 0
        ? "Ve výřezu žádná taková stanice není"
        : shown === matching
          ? `Stanic ve výřezu: ${matching}`
          : `Zobrazeno ${shown} z ${matching}${NBSP}stanic ve výřezu, ${
              k >= MAX_ZOOM ? "ostatní jsou v seznamu" : "přibližte pro další"
            }`;

  const wholeCountry = () => {
    setArea(null);
    go(zoomIdentity);
  };
  const toArea = (chosen: RiverArea) => {
    setArea(chosen);
    const inArea = gauges.filter((g) => g.area === chosen);
    if (inArea.length === 0 || width === 0) return;
    const xs = inArea.map((g) => g.x);
    const ys = inArea.map((g) => g.y);
    const [minX, maxX, minY, maxY] = [
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...ys),
      Math.max(...ys),
    ];
    // A margin of one mark on each side, so no gauge of the area sits on the edge.
    const scale = Math.min(
      MAX_ZOOM,
      Math.max(
        1,
        Math.min(
          (width - 2 * gap) / ((maxX - minX) * unit || 1),
          (height - 2 * gap) / ((maxY - minY) * unit || 1),
        ),
      ),
    );
    go(centredOn((minX + maxX) / 2, (minY + maxY) / 2, scale));
  };

  /** Outside the chosen basin: drawn faintly and without a name. */
  const isOutside = (g: ViewGauge) => area !== null && g.area !== area && g.slug !== selected;

  const labels =
    width > 0 && geometry
      ? placeLabels({
          width,
          height,
          zoom: k,
          marks: marks.map((m) => ({
            x: m.x,
            y: m.y,
            river: m.gauge.river,
            name: m.gauge.name,
            selected: m.gauge.slug === selected,
            unnamed: isOutside(m.gauge),
          })),
          cities: geometry.cities.map((c) => ({ name: c.name, ...onScreen(c) })),
        })
      : [];

  // Lines keep a steady weight: they grow much less than the map does.
  const line = (base: number) => base / k ** 0.7;
  const rivers = wantDetail && detail ? detail.rivers : geometry?.rivers;
  const gauged = wantDetail && detail ? detail.rivers.gauged : null;
  const cityDot = 2.3 / k ** 0.7;
  const basin = area !== null ? basins?.areas[area] : undefined;

  return (
    <section class="map-panel river-map-panel" aria-label="Mapa řek">
      <div class="map-tools">
        <div class="zoom-buttons" role="group" aria-label="Přiblížení mapy">
          <button
            type="button"
            aria-label="Přiblížit"
            title="Přiblížit"
            disabled={k >= MAX_ZOOM}
            onClick={() => zoomBy(ZOOM_STEP)}
          >
            +
          </button>
          <button
            type="button"
            aria-label="Oddálit"
            title="Oddálit"
            disabled={k <= 1}
            onClick={() => zoomBy(1 / ZOOM_STEP)}
          >
            −
          </button>
          <button
            type="button"
            class="whole"
            disabled={k <= 1 && area === null}
            onClick={wholeCountry}
          >
            Celá ČR
          </button>
        </div>
        <select
          aria-label="Povodí"
          value={area ?? ""}
          onChange={(event) => {
            const chosen = event.currentTarget.value as RiverArea | "";
            if (chosen === "") wholeCountry();
            else toArea(chosen);
          }}
        >
          <option value="">Všechna povodí</option>
          {RIVER_AREAS.map((one) => (
            <option key={one} value={one}>
              Povodí {AREA_LABEL[one]}
            </option>
          ))}
        </select>
      </div>

      <div
        ref={element}
        class={`rmap${k > 1 ? " zoomed" : ""}${width === 0 ? " map-placeholder" : ""}`}
        data-zoom={k.toFixed(2)}
        style={{ aspectRatio: `${RIVER_FRAME.width} / ${frameHeight}` }}
      >
        {width > 0 && (
          <svg
            class="layers"
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id="landfill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="#0D1D30" />
                <stop offset="1" stop-color="#0A1727" />
              </linearGradient>
            </defs>
            <g
              transform={`translate(${view.x} ${view.y}) scale(${k * unit}) translate(0 ${offsetY})`}
            >
              {geometry && <path d={geometry.border} fill="url(#landfill)" />}
              <image
                href={phone && k < 2 ? "/map/hillshade-880.webp" : "/map/hillshade-1760.webp"}
                x="0"
                y="0"
                width={RIVER_FRAME.width}
                height={RIVER_FRAME.height}
                preserveAspectRatio="none"
                // The relief steps back as the rivers' detail comes forward.
                opacity={k < DETAIL_FROM_ZOOM ? 1 : Math.max(0.3, 1 - (k - DETAIL_FROM_ZOOM) / 6)}
              />
              {rivers && (
                <g fill="none" stroke="#4FB3F0" stroke-linecap="round" stroke-linejoin="round">
                  {gauged && <path d={gauged} stroke-opacity="0.45" stroke-width={line(0.6)} />}
                  <path d={rivers.feeder} stroke-opacity="0.45" stroke-width={line(0.66)} />
                  <path d={rivers.tributary} stroke-opacity="0.62" stroke-width={line(0.96)} />
                  <path d={rivers.main} stroke-opacity="0.8" stroke-width={line(1.45)} />
                </g>
              )}
              {geometry && (
                <path
                  d={geometry.border}
                  fill="none"
                  stroke="#3A6A98"
                  stroke-opacity="0.7"
                  stroke-width={line(1)}
                />
              )}
              {basin && (
                <>
                  {/* Everything but the basin steps back: a frame with the basin cut out. */}
                  <path
                    class="around-basin"
                    d={`M0 0H${RIVER_FRAME.width}V${RIVER_FRAME.height}H0Z${basin}`}
                    fill-rule="evenodd"
                  />
                  <path class="basin" d={basin} stroke-width={line(1.8)} />
                </>
              )}
              {geometry?.cities.map((c) => (
                <circle key={c.name} cx={c.x} cy={c.y} r={cityDot} fill="#C9D8EA" opacity="0.55" />
              ))}
            </g>
          </svg>
        )}
        {labels.map((label) => (
          <span
            key={`${label.kind} ${label.text}`}
            class={`map-name ${label.kind}`}
            aria-hidden="true"
            style={{ left: `${label.x}px`, top: `${label.y}px` }}
          >
            {label.text}
          </span>
        ))}
        {marks.map(({ gauge, x, y }) => (
          <button
            key={gauge.slug}
            type="button"
            class={`gauge-mark${gauge.floodStage !== null ? " flood" : ""}${isOutside(gauge) ? " outside" : ""}`}
            aria-label={gaugeAria(gauge)}
            aria-pressed={gauge.slug === selected}
            style={{ left: `${x}px`, top: `${y}px` }}
            onClick={() => onSelect(gauge.slug)}
          >
            <Mark state={gauge.shown} flood={gauge.floodStage !== null} />
          </button>
        ))}
      </div>
      <p class="map-count">{count}</p>
      {children}
    </section>
  );
}
