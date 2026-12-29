/** View model: what the page shows, derived from latest.json and the page's clock. */
import { NBSP, formatDate } from "./format.ts";
import { computeHeadline, visibleStatus, type Headline } from "../shared/headline.ts";
import type { Latest, LatestStation } from "../shared/latest.ts";
import { STATUS_LABELS, type Status } from "../shared/status.ts";

/** CSS custom properties for a status colour: of its mark and of its text (styles.css). */
export const statusVars = (status: Status) => ({
  "--c": `var(--status-${status})`,
  "--c-text": `var(--status-${status}-text)`,
});

export const statusLabel = (status: Status) => STATUS_LABELS[status];
export const statusLower = (status: Status) =>
  STATUS_LABELS[status].charAt(0).toLowerCase() + STATUS_LABELS[status].slice(1);

export interface ViewStation extends LatestStation {
  /** Status the visitor sees: the build's, or "Bez dat" once the data is 36 h old. */
  status: Status;
}

export interface Group {
  basin: LatestStation["basin"];
  title: string;
  stations: ViewStation[];
}

export interface View {
  stations: ViewStation[];
  byId: Map<string, ViewStation>;
  groups: Group[];
  headline: Headline;
  lastSuccessfulFetch: string | null;
  /** The newest data is older than 36 hours. */
  stale: boolean;
}

/** List order of the Povodí (design brief §4). */
const BASIN_ORDER: LatestStation["basin"][] = ["vltavy", "labe", "ohre", "moravy", "odry"];

export function buildView(latest: Latest, now: Date): View {
  const stations = latest.stations.map((s): ViewStation => ({
    ...s,
    status: visibleStatus(s.buildStatus, s.measuredAt, now),
  }));
  const groups = BASIN_ORDER.map((basin) => {
    const inBasin = stations
      .filter((s) => s.basin === basin)
      .sort((a, b) => a.name.localeCompare(b.name, "cs"));
    return { basin, title: inBasin[0]?.sourceName ?? "", stations: inBasin };
  }).filter((g) => g.stations.length > 0);

  const stale =
    latest.lastSuccessfulFetch === null ||
    now.getTime() - Date.parse(latest.lastSuccessfulFetch) > 36 * 3600_000;

  return {
    stations,
    byId: new Map(stations.map((s) => [s.id, s])),
    groups,
    headline: computeHeadline(stations),
    lastSuccessfulFetch: latest.lastSuccessfulFetch,
    stale,
  };
}

/** A count above the map that filters the map and the list. */
export type StatusFilter = "above-storage" | "high" | "medium" | "low" | "outside";

/** The statuses without a fill rating, counted together as "mimo hodnocení". */
export const isOutsideRating = (status: Status) =>
  status === "planned" || status === "no-data" || status === "level-only";

/** Whether a station passes the filter. */
export const matchesStatus = (station: ViewStation, filter: StatusFilter | null) =>
  filter === null ||
  (filter === "outside" ? isOutsideRating(station.status) : station.status === filter);

/** "1 nádrž", "3 nádrže", "117 nádrží" */
export const reservoirsText = (count: number) =>
  `${count}${NBSP}${count === 1 ? "nádrž" : count >= 2 && count <= 4 ? "nádrže" : "nádrží"}`;

/** Fill as the list and map show it: a percentage only for rated statuses. */
export function shownFill(station: ViewStation): number | null {
  return station.status === "no-data" || station.status === "level-only"
    ? null
    : station.fillPctRaw;
}

/** Explanation for stations outside the rating (station-detail spec, "Note for stations outside the rating"). */
export function noteFor(station: ViewStation): string | null {
  switch (station.status) {
    case "planned":
      return `${station.overrideReason ?? "Správce hladinu snížil záměrně"}. Nejde o projev sucha.`.replace(
        "..",
        ".",
      );
    case "level-only":
      switch (station.levelOnlyReason) {
        case "no-zone":
          return "Tato nádrž nemá vymezený zásobní prostor, proto u ní neuvádíme naplnění.";
        case "zero-height-zone":
          return "Zásobní hladina je u této nádrže stejná jako hladina stálého nadržení. Povodí proto uvádí naplnění jen jako 0, nebo 100 %, a my ho neukazujeme.";
        default:
          return "Povodí u této nádrže naplnění neuvádí.";
      }
    case "no-data":
      if (station.sourceStatus === "paused" && station.isLastKnown && station.measuredAt) {
        return `Data z ${station.sourceName} nestahujeme každý den. Poslední známé hodnoty jsou z ${formatDate(station.measuredAt)}, aktuální stav najdete na webu Povodí.`;
      }
      if (station.sourceStatus === "paused") {
        return `Data z ${station.sourceName} zatím nestahujeme. Aktuální stav najdete na webu Povodí.`;
      }
      return station.measuredAt
        ? `Dnešní měření se nepodařilo načíst. Poslední známé hodnoty jsou z ${formatDate(station.measuredAt)}.`
        : "Povodí pro tuto nádrž dnes nezveřejnilo žádné měření.";
    default:
      return null;
  }
}

/** Accessible name of a station's circle or row. */
export function stationAria(station: ViewStation): string {
  const fill = shownFill(station);
  if (fill === null) return `${station.name}: ${statusLower(station.status)}`;
  return `${station.name}: ${Math.round(fill)} % zásobního prostoru, ${statusLower(station.status)}`;
}
