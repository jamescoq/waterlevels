/**
 * The river map (river-map spec): the reservoir map's border, relief and rivers, zoomable from
 * the whole country to 8×, with one mark per gauge as a button over the drawing. Which gauges
 * are shown at which zoom comes from placement.ts, so marks never overlap.
 */
import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { GAUGE_NAMES_FROM_ZOOM, placeLabels } from "./labels.ts";
import { Mark } from "./Mark.tsx";
import { minimumZooms } from "./placement.ts";
import { outlineTest, riverLines, riverNamer } from "./riverNames.ts";
import { gaugeAria, matchesFilter, type RiverFilter, type ViewGauge } from "./view.ts";
import { NBSP } from "../format.ts";
import { ZoomMap, useMapShapes } from "../map/MapLayers.tsx";
import { MapTools } from "../map/MapTools.tsx";
import { MAX_ZOOM, useMapZoom } from "../map/useMapZoom.ts";
import { MAP_FRAME, type Area } from "../../shared/areas.ts";

/** A gauge chosen in the list is shown at least this close. */
const SELECT_ZOOM = 4;
/** Smallest distance between two marks' centres, in px; the narrower one below 600 px of map. */
const MARK_GAP = 28;
const NARROW_MARK_GAP = 26;
const NARROW_MAP = 600;
/** The map stands once it has not moved for this long, ms; names then look for new places. */
const STANDS_AFTER_MS = 150;
/** On phones the frame is taller than the country, so a zoomed map has room to pan. */
const FRAMES = { wide: MAP_FRAME.height, phone: 690 };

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
  /** The basin chosen in the menu, outlined on the map. */
  area: Area | null;
  onArea: (area: Area | null) => void;
  selected: string | null;
  /** Moves the map to this gauge. */
  focus: MapFocus | null;
  onSelect: (slug: string) => void;
  /** The gauges inside the map's view, whenever that set changes. */
  onInView: (slugs: ReadonlySet<string>) => void;
  /** Legend and credit, under the map. */
  children?: ComponentChildren;
}

export function RiverMap({
  phone,
  gauges,
  filter,
  area,
  onArea,
  selected,
  focus,
  onSelect,
  onInView,
  children,
}: RiverMapProps) {
  const frameHeight = phone ? FRAMES.phone : FRAMES.wide;
  const chosen = selected === null ? undefined : gauges.find((g) => g.slug === selected);
  const zoom = useMapZoom(frameHeight, chosen ?? null);
  const { width, height, unit, k, onScreen, inside } = zoom;
  const shapes = useMapShapes(k, area);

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
    const needs = zooms[candidates.indexOf(gauge)] ?? Infinity;
    zoom.moveTo(gauge, Math.min(MAX_ZOOM, Math.max(SELECT_ZOOM, needs)), focus.animate);
  });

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

  const toArea = (to: Area | null) => {
    onArea(to);
    if (to === null) zoom.wholeCountry();
    // A margin of one mark, so no gauge of the area sits on the edge.
    else
      zoom.fit(
        gauges.filter((g) => g.area === to),
        gap,
      );
  };

  /** Outside the chosen basin: drawn faintly and without a name. */
  const isOutside = (g: ViewGauge) => area !== null && g.area !== area && g.slug !== selected;

  const lines = useMemo(
    () => (shapes.detail ? riverLines(shapes.detail.rivers) : null),
    [shapes.detail],
  );
  const within = useMemo(
    () => (shapes.basin === null ? undefined : outlineTest(shapes.basin)),
    [shapes.basin],
  );
  const nameRivers = useMemo(riverNamer, [lines]);
  const viewKey = `${zoom.view.k} ${zoom.view.x} ${zoom.view.y} ${width} ${height}`;
  const [standing, setStanding] = useState(viewKey);
  useEffect(() => {
    const timer = setTimeout(() => setStanding(viewKey), STANDS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [viewKey]);
  const { labels, rivers } =
    width > 0 && shapes.geometry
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
          cities: shapes.geometry.cities.map((c) => ({ name: c.name, ...onScreen(c) })),
          nameRivers:
            lines === null
              ? undefined
              : (free) =>
                  nameRivers({
                    rivers: lines,
                    width,
                    height,
                    scale: k * unit,
                    corner: onScreen({ x: 0, y: 0 }),
                    free,
                    within,
                    moving: standing !== viewKey,
                  }),
        })
      : { labels: [], rivers: [] };

  return (
    <section class="map-panel river-map-panel" aria-label="Mapa řek">
      <MapTools zoom={zoom} area={area} onArea={toArea} />
      <ZoomMap zoom={zoom} shapes={shapes} phone={phone} frames={FRAMES}>
        {k >= GAUGE_NAMES_FROM_ZOOM && (
          <svg
            class="river-names"
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden="true"
            focusable="false"
          >
            {rivers.map(({ id, text, weight, at, path, boxes }) => (
              <g key={id} transform={`translate(${at.x} ${at.y})`}>
                {path === null ? (
                  <text class={weight} x={boxes[0]!.x - at.x + 2} y={boxes[0]!.y - at.y + 11}>
                    {text}
                  </text>
                ) : (
                  <>
                    <path id={`river-name-${id}`} d={path} />
                    <text class={weight}>
                      <textPath href={`#river-name-${id}`} startOffset="50%" text-anchor="middle">
                        {text}
                      </textPath>
                    </text>
                  </>
                )}
              </g>
            ))}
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
      </ZoomMap>
      <p class="map-count">{count}</p>
      {children}
    </section>
  );
}
