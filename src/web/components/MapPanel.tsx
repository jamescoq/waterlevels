/**
 * The reservoir map (station-map spec): the map both pages share, one circle per station, names
 * and a legend. The circles' places at 1× come laid out from the build, apart from each other.
 */
import { useEffect, useRef } from "preact/hooks";
import {
  STATUS_STYLE,
  matchesStatus,
  shownFill,
  stationAria,
  statusVars,
  type StatusFilter,
  type ViewStation,
} from "../model.ts";
import { formatPct } from "../format.ts";
import { circleGrowth, circleOnMap } from "../map/circles.ts";
import { DETAIL_FROM_ZOOM, ZoomMap, useMapShapes } from "../map/MapLayers.tsx";
import { MapTools } from "../map/MapTools.tsx";
import { namePlace, placeStationLabels } from "../map/stationLabels.ts";
import { useMapZoom } from "../map/useMapZoom.ts";
import { MAP_FRAME, type Area } from "../../shared/areas.ts";
import type { Status } from "../../shared/status.ts";

/** Cities named at the whole country's view, as in the design (brief §3); all once zoomed in. */
const WIDE_CITIES = new Set([
  "Praha",
  "Brno",
  "Ostrava",
  "Plzeň",
  "České Budějovice",
  "Hradec Králové",
  "Olomouc",
  "Liberec",
]);

/** Names always shown for circles at least this large at 1× (≈ 60 mil. m³ of storage). */
const LABEL_MIN_DIAMETER = 29;
const MIN_DIAMETER = 18;
const MIN_HIT = 28;
/** Phone map (station-map spec: 10 px minimum on phones); 24 px touch area like the design. */
const PHONE_MIN_DIAMETER = 10;
const PHONE_MIN_HIT = 24;
const PHONE_FRAME_WIDTH = 358;
const FRAMES = { wide: MAP_FRAME.height, phone: MAP_FRAME.height };
/** Space kept around a Povodí's reservoirs when the map moves to it, px. */
const FIT_MARGIN = 36;

/** A station chosen in the list, to be brought into view. */
export interface StationFocus {
  id: string;
  /** Grows with every request, so the same station can be asked for again. */
  seq: number;
}

export interface MapPanelProps {
  /** Phone layout: phone circle positions, no hover preview, fewer labels. */
  phone: boolean;
  stations: ViewStation[];
  filter: StatusFilter | null;
  /** The Povodí chosen in the menu. */
  area: Area | null;
  onArea: (area: Area | null) => void;
  selectedId: string | null;
  focus: StationFocus | null;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  /** The stations inside the map's view, whenever that set changes. */
  onInView: (ids: ReadonlySet<string>) => void;
}

type PlacedStation = ViewStation & {
  place: NonNullable<ViewStation["place"]>;
  desktop: NonNullable<ViewStation["desktop"]>;
  phone: NonNullable<ViewStation["phone"]>;
};
const isPlaced = (s: ViewStation): s is PlacedStation =>
  s.place !== null && s.desktop !== null && s.phone !== null;

export function MapPanel({
  phone,
  stations,
  filter,
  area,
  onArea,
  selectedId,
  focus,
  hoveredId,
  onHover,
  onSelect,
  onInView,
}: MapPanelProps) {
  const placed = stations.filter(isPlaced);
  const chosen = placed.find((s) => s.id === selectedId);
  const zoom = useMapZoom(phone ? FRAMES.phone : FRAMES.wide, chosen?.place ?? null);
  const { width, height, k, view, unit, offsetY } = zoom;
  const shapes = useMapShapes(k, area);

  const minD = phone ? PHONE_MIN_DIAMETER : MIN_DIAMETER;
  const minHit = phone ? PHONE_MIN_HIT : MIN_HIT;
  const all =
    width === 0
      ? []
      : placed.map((station) => ({
          station,
          ...circleOnMap(
            {
              place: station.place,
              circle: phone ? station.phone : station.desktop,
              frameWidth: phone ? PHONE_FRAME_WIDTH : MAP_FRAME.width,
            },
            { ...view, unit, offsetY },
            minD,
          ),
        }));

  // A station chosen in the list is brought into view; one already there leaves the map alone.
  const focused = useRef(0);
  useEffect(() => {
    if (!focus || width === 0 || focused.current === focus.seq) return;
    focused.current = focus.seq;
    const circle = all.find((c) => c.station.id === focus.id);
    if (circle && !zoom.inside(circle)) zoom.moveTo(circle.station.place, 1);
  });

  const inViewKey =
    width > 0
      ? all
          .filter(zoom.inside)
          .map((c) => c.station.id)
          .join(" ")
      : null;
  useEffect(() => {
    if (inViewKey !== null) onInView(new Set(inViewKey === "" ? [] : inViewKey.split(" ")));
  }, [inViewKey, onInView]);

  // The circles at least partly in view; the chosen one also when the filter leaves it out.
  const circles = all.filter(
    ({ station, x, y, r }) =>
      (matchesStatus(station, filter) || station.id === selectedId) &&
      x + r > 0 &&
      x - r < width &&
      y + r > 0 &&
      y - r < height,
  );
  /** Not of the chosen Povodí: drawn faintly and without a name. */
  const isOutside = (s: ViewStation) => area !== null && s.basin !== area && s.id !== selectedId;

  /** The second outline of "Nad zásobní hladinou". */
  const ringOf = (s: ViewStation) => (s.status === "above-storage" ? 5 * circleGrowth(k) : 0);

  const zoomedIn = k >= DETAIL_FROM_ZOOM;
  const labels = placeStationLabels({
    width,
    height,
    circles: circles.map(({ station: s, x, y, r }) => ({
      id: s.id,
      name: s.name,
      x,
      y,
      r,
      ring: ringOf(s),
      // On a phone's wide view only the chosen station is named; the map is too small for more.
      forced:
        s.id === selectedId || (!isOutside(s) && !phone && s.desktop.r * 2 >= LABEL_MIN_DIAMETER),
    })),
    cities:
      phone && !zoomedIn
        ? []
        : (shapes.geometry?.cities ?? [])
            .filter((c) => zoomedIn || WIDE_CITIES.has(c.name))
            .map((c) => ({ name: c.name, ...zoom.onScreen(c) })),
    fill: zoomedIn,
  });

  const toArea = (to: Area | null) => {
    onArea(to);
    if (to === null) zoom.wholeCountry();
    // The reservoirs its Povodí manages, also those outside the river's own basin.
    else
      zoom.fit(
        placed.filter((s) => s.basin === to).map((s) => s.place),
        FIT_MARGIN,
      );
  };

  return (
    <section class="map-panel" aria-label="Mapa nádrží">
      <MapTools zoom={zoom} area={area} onArea={toArea} />
      <ZoomMap zoom={zoom} shapes={shapes} phone={phone} glow frames={FRAMES}>
        {labels.cities.map((city) => (
          <span
            key={city.text}
            class="map-name city"
            aria-hidden="true"
            style={{ left: `${city.x}px`, top: `${city.y}px` }}
          >
            {city.text}
          </span>
        ))}
        {circles.map(({ station: s, x, y, r }) => {
          const size = r * 2;
          const hit = Math.max(minHit, size);
          const hovered = hoveredId === s.id;
          const selected = selectedId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              class={`resbtn${isOutside(s) ? " outside" : ""}`}
              aria-label={stationAria(s)}
              aria-pressed={selected}
              style={{
                left: `${x}px`,
                top: `${y}px`,
                width: `${hit}px`,
                height: `${hit}px`,
                zIndex: hovered ? 2050 : selected ? 2000 : Math.round(1000 - size),
              }}
              // Phones have no preview (station-map spec, "Preview on desktop").
              onMouseEnter={phone ? undefined : () => onHover(s.id)}
              onMouseLeave={phone ? undefined : () => onHover(null)}
              onFocus={phone ? undefined : () => onHover(s.id)}
              onBlur={phone ? undefined : () => onHover(null)}
              onClick={() => onSelect(s.id)}
            >
              <Disc
                status={s.status}
                fill={shownFill(s)}
                size={`${size}px`}
                hovered={hovered}
                selected={selected}
              />
            </button>
          );
        })}
        {circles
          .filter(
            ({ station: s }) => s.id === hoveredId || (labels.names.has(s.id) && !isOutside(s)),
          )
          .map(({ station: s, x, y, r }) => {
            const hovered = s.id === hoveredId;
            const text = hovered ? `${s.name} · ${formatPct(shownFill(s))}` : s.name;
            const at =
              (hovered ? null : labels.names.get(s.id)) ??
              namePlace(
                { name: text, x, y, r: r * (hovered ? 1.25 : 1), ring: ringOf(s) },
                { width, height },
              );
            return (
              <span
                key={`label-${s.id}`}
                class={`map-label${hovered ? " hovered" : ""}${s.id === selectedId ? " selected" : ""}`}
                aria-hidden="true"
                style={{ left: `${at.x}px`, top: `${at.y}px`, transform: "translateX(-50%)" }}
              >
                {text}
              </span>
            );
          })}
      </ZoomMap>
      <Legend />
      {/* OpenStreetMap and Copernicus ask for the credit where the map is seen; the full
          notices are on the methodology page. */}
      <p class="map-credit">
        Řeky © <a href="https://www.openstreetmap.org/copyright">přispěvatelé OpenStreetMap</a> ·
        reliéf: Copernicus WorldDEM-90 © DLR e.V., Airbus · hranice: Natural Earth ·{" "}
        <a href="/metodika/#licence">mapové podklady</a>
      </p>
    </section>
  );
}

function Disc({
  status,
  fill,
  size,
  hovered,
  selected,
}: {
  status: Status;
  fill: number | null;
  size: string;
  hovered: boolean;
  selected: boolean;
}) {
  const { rgb, color } = STATUS_STYLE[status];
  const over = status === "above-storage";
  const noData = status === "no-data";
  // The three statuses outside the rating differ by shape, not only by shade of grey:
  // dashed and empty (Bez dat), hatched (Plánované snížení), waterline (Jen hladina).
  const mark = noData ? " dashed" : status === "planned" ? " hatched" : "";
  // Built up as in the design (brief §3): glow, double outline, selection ring, hover glow.
  const shadows = [`0 0 14px rgba(${rgb}, ${noData ? 0 : 0.45})`];
  let edge = 0;
  if (over) {
    shadows.push(`0 0 0 2.5px #050B16`, `0 0 0 4.5px ${color}`);
    edge = 4.5;
  }
  if (selected) shadows.push(`0 0 0 ${edge + 3}px #050B16`, `0 0 0 ${edge + 5}px #E8F1FB`);
  if (hovered) shadows.push(`0 0 24px 8px rgba(${rgb}, 0.7)`);
  return (
    <>
      {over && <span class="pulse" style={{ ...statusVars(status), width: size, height: size }} />}
      <span
        class={`disc${mark}`}
        style={{
          ...statusVars(status),
          width: size,
          height: size,
          boxShadow: shadows.join(", "),
          transform: hovered ? "scale(1.25)" : undefined,
        }}
      >
        {fill !== null && (
          <span class="fill" style={{ height: `${Math.min(100, Math.max(0, fill))}%` }} />
        )}
        {status === "level-only" && <span class="waterline" />}
      </span>
    </>
  );
}

const LEGEND: {
  status: Status;
  title: string;
  sub: string;
  kind?: "over" | "dashed" | "hatched" | "level-only";
}[] = [
  {
    status: "above-storage",
    title: "Nad zásobní hladinou",
    sub: "voda v retenčním prostoru",
    kind: "over",
  },
  { status: "high", title: "Vysoká zásoba", sub: "70 % a více" },
  { status: "medium", title: "Střední zásoba", sub: "40–70 %" },
  { status: "low", title: "Nízká zásoba", sub: "pod 40 %" },
  {
    status: "planned",
    title: "Plánované snížení",
    sub: "záměr správce, nejde o sucho",
    kind: "hatched",
  },
  { status: "level-only", title: "Jen hladina", sub: "naplnění se neuvádí", kind: "level-only" },
  { status: "no-data", title: "Bez dat", sub: "měření se nenačetlo", kind: "dashed" },
];

function Legend() {
  return (
    <ul class="legend" aria-label="Legenda">
      {LEGEND.map((item) => (
        <li key={item.status}>
          <span
            class={`swatch${item.kind ? ` ${item.kind}` : ""}`}
            style={statusVars(item.status)}
            aria-hidden="true"
          />
          <span>
            <span class="title">{item.title}</span>
            <span class="sub">{item.sub}</span>
          </span>
        </li>
      ))}
      <li>
        <span class="size-key" aria-hidden="true">
          <span style={{ width: "12px", height: "12px" }} />
          <span style={{ width: "20px", height: "20px" }} />
          <span style={{ width: "30px", height: "30px" }} />
        </span>
        <span>Velikost kruhu = objem zásobního prostoru</span>
      </li>
    </ul>
  );
}
