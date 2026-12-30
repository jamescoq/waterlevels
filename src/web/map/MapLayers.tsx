/**
 * The drawing under both maps: border, relief, rivers, cities and the chosen basin. The finer
 * rivers and the basins' outlines are loaded only once they are needed.
 */
import type { ComponentChildren } from "preact";
import { useTheme } from "../useTheme.ts";
import { useEffect, useMemo, useState } from "preact/hooks";
import type { MapZoom } from "./useMapZoom.ts";
import { MAP_FRAME, type Area } from "../../shared/areas.ts";
import type { BasinShapes } from "../../shared/basins.ts";
import type { MapGeometry } from "../../shared/geometry.ts";
import { pathOf, type RiverDetail } from "../../shared/river-detail.ts";

/** The finer river lines are loaded and drawn from this zoom. */
export const DETAIL_FROM_ZOOM = 2;

/** A map file, or null while it loads and when it cannot be had: the map works without it. */
function useMapFile<T>(name: string, wanted: boolean, valid: (file: T) => boolean): T | null {
  const [file, setFile] = useState<T | null>(null);
  const load = wanted && file === null;
  useEffect(() => {
    if (!load) return;
    fetch(`/map/${name}?v=${__BUILD_ID__}`)
      .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
      .then(
        (loaded) => setFile(loaded && valid(loaded) ? loaded : null),
        () => setFile(null),
      );
  }, [load]);
  return file;
}

export function useMapShapes(k: number, area: Area | null) {
  const geometry = useMapFile<MapGeometry>("geometry.json", true, () => true);
  const wantDetail = k >= DETAIL_FROM_ZOOM;
  const detail = useMapFile<RiverDetail>("rivers-detail.json", wantDetail, (f) => !!f.rivers);
  const basins = useMapFile<BasinShapes>("basins.json", area !== null, (f) => !!f.areas);
  return {
    geometry,
    detail: wantDetail ? detail : null,
    basin: area === null ? null : (basins?.areas[area] ?? null),
  };
}

export type MapShapes = ReturnType<typeof useMapShapes>;

/** The map's element: the drawing, with the marks and names given as children over it. */
export function ZoomMap({
  zoom,
  shapes,
  phone,
  glow = false,
  frames,
  children,
}: {
  zoom: MapZoom;
  shapes: MapShapes;
  phone: boolean;
  /** A soft glow along the border and the rivers in the wide view. */
  glow?: boolean;
  /** Height of the map's frame when it is 880 wide, on wide screens and on phones. */
  frames: { wide: number; phone: number };
  children?: ComponentChildren;
}) {
  const { width, k } = zoom;
  return (
    <div
      ref={zoom.element}
      // Until the map is drawn, the relief alone: it is in the prerendered HTML, so the page's
      // largest image does not wait for the script, and it already has the map's exact size.
      class={`zoom-map${k > 1 ? " zoomed" : ""}${width === 0 ? " map-placeholder" : ""}`}
      data-zoom={k.toFixed(2)}
      // The stylesheet picks one by the screen's width, so the page keeps its layout when the
      // script starts on a phone.
      style={{
        "--frame": `${MAP_FRAME.width} / ${frames.wide}`,
        "--frame-phone": `${MAP_FRAME.width} / ${frames.phone}`,
        "--relief-height": `${(100 * MAP_FRAME.height) / frames.wide}%`,
        "--relief-height-phone": `${(100 * MAP_FRAME.height) / frames.phone}%`,
      }}
    >
      {width > 0 && <Layers zoom={zoom} shapes={shapes} phone={phone} glow={glow} />}
      {children}
    </div>
  );
}

function Layers({
  zoom,
  shapes: { geometry, detail, basin },
  phone,
  glow,
}: {
  zoom: MapZoom;
  shapes: MapShapes;
  phone: boolean;
  glow: boolean;
}) {
  const { width, height, unit, offsetY, view, k } = zoom;
  const relief = useTheme() === "light" ? "/map/hillshade-light" : "/map/hillshade";
  // Lines keep a steady weight: they grow much less than the map does.
  const line = (base: number) => base / k ** 0.7;
  const fine = useMemo(
    () =>
      detail && {
        main: pathOf(detail.rivers.main),
        tributary: pathOf(detail.rivers.tributary),
        feeder: pathOf(detail.rivers.feeder),
        gauged: pathOf(detail.rivers.gauged),
      },
    [detail],
  );
  const rivers = fine ?? geometry?.rivers;
  // A blur over the whole map is slow to draw anew at every step of a zoom.
  const blurred = glow && k === 1 ? geometry : null;
  return (
    <svg class="layers" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="landfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" class="land-top" />
          <stop offset="1" class="land-bottom" />
        </linearGradient>
        <filter id="glow" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
      </defs>
      <g transform={`translate(${view.x} ${view.y}) scale(${k * unit}) translate(0 ${offsetY})`}>
        {blurred && (
          <path
            d={blurred.border}
            fill="none"
            class="land-glow"
            stroke-width="9"
            opacity="0.18"
            filter="url(#glow)"
          />
        )}
        {geometry && <path d={geometry.border} fill="url(#landfill)" />}
        <image
          // A new picture for the other mode: the old one would stay on until it has loaded.
          key={relief}
          href={`${relief}-${phone && k < 2 ? 880 : 1760}.webp`}
          x="0"
          y="0"
          width={MAP_FRAME.width}
          height={MAP_FRAME.height}
          preserveAspectRatio="none"
          // The relief steps back as the rivers' detail comes forward.
          opacity={k < DETAIL_FROM_ZOOM ? 1 : Math.max(0.3, 1 - (k - DETAIL_FROM_ZOOM) / 6)}
        />
        {blurred && (
          <g fill="none" class="rivers-glow" stroke-linecap="round" stroke-linejoin="round">
            <path
              d={blurred.rivers.tributary}
              stroke-opacity="0.25"
              stroke-width="3.3"
              filter="url(#glow)"
            />
            <path
              d={blurred.rivers.main}
              stroke-opacity="0.35"
              stroke-width="5"
              filter="url(#glow)"
            />
          </g>
        )}
        {rivers && (
          <g fill="none" class="rivers" stroke-linecap="round" stroke-linejoin="round">
            {fine && <path d={fine.gauged} stroke-opacity="0.45" stroke-width={line(0.6)} />}
            <path d={rivers.feeder} stroke-opacity="0.45" stroke-width={line(0.66)} />
            <path d={rivers.tributary} stroke-opacity="0.62" stroke-width={line(0.96)} />
            <path d={rivers.main} stroke-opacity="0.8" stroke-width={line(1.45)} />
          </g>
        )}
        {geometry && (
          <path
            d={geometry.border}
            fill="none"
            class="land-edge"
            stroke-opacity="0.7"
            stroke-width={line(1)}
          />
        )}
        {basin && (
          <>
            {/* Everything but the basin steps back: a frame with the basin cut out. */}
            <path
              class="around-basin"
              d={`M0 0H${MAP_FRAME.width}V${MAP_FRAME.height}H0Z${basin}`}
              fill-rule="evenodd"
            />
            <path class="basin" d={basin} stroke-width={line(1.8)} />
          </>
        )}
        {geometry?.cities.map((c) => (
          <circle key={c.name} cx={c.x} cy={c.y} r={2.3 / k ** 0.7} class="city" opacity="0.55" />
        ))}
      </g>
    </svg>
  );
}
