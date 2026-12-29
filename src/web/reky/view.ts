/**
 * What the river page shows at the visitor's time: each gauge's shown state (the build's state,
 * or "Bez aktuálních dat" by the 36-hour rule), the counts, the headline, and the page's Czech
 * wording of values (river-status and river-map specs).
 */
import { NBSP, czNumber } from "../format.ts";
import { daysAtLeast } from "../../shared/river-status.ts";
import type { BuiltState, Rivers } from "../../shared/rivers.ts";
import { isStale } from "../../shared/status.ts";

export type ShownState = BuiltState | "stale";
export type ViewGauge = Rivers["gauges"][number] & { shown: ShownState };
/** A count above the map that filters the map and the list. */
export type RiverFilter = ShownState | "flood";

export interface RiverView {
  /** In the data's order: the most important gauge first. */
  gauges: ViewGauge[];
  counts: Record<RiverFilter, number>;
  headline: string;
  /** The part of the headline set in the accent colour, "194 z 450"; null without rated gauges. */
  headlineCount: string | null;
  /** Time of the last successful river collection; null before the first one. */
  collectedAt: string | null;
}

export const STATE_LABEL: Record<ShownState, string> = {
  low: "Nízký průtok",
  usual: "Běžný průtok",
  high: "Vysoký průtok",
  "no-comparison": "Bez srovnání",
  stale: "Bez aktuálních dat",
};
export const FLOOD_LABEL = "Povodňový stupeň";

/** The legend and the counts above the map, in their order; the hint explains each state. */
export const LEGEND: { key: RiverFilter; label: string; hint: string }[] = [
  { key: "high", label: STATE_LABEL.high, hint: "jako v nejvodnější čtvrtině roku" },
  { key: "usual", label: STATE_LABEL.usual, hint: "prostřední polovina roku" },
  { key: "low", label: STATE_LABEL.low, hint: "jako v nejsušší čtvrtině roku" },
  {
    key: "no-comparison",
    label: STATE_LABEL["no-comparison"],
    hint: "chybí průtok nebo běžné hodnoty",
  },
  { key: "stale", label: STATE_LABEL.stale, hint: "měření je starší než 36 hodin" },
  { key: "flood", label: FLOOD_LABEL, hint: "podle ČHMÚ" },
];

/** Counted above the map only when there are some; the legend explains them always. */
const ONLY_WHEN_ANY: readonly RiverFilter[] = ["stale", "flood"];
export const countedStates = (counts: RiverView["counts"]) =>
  LEGEND.filter((entry) => counts[entry.key] > 0 || !ONLY_WHEN_ANY.includes(entry.key));

export const LEAD =
  "Průtok porovnáváme s tím, co je na stanici během roku běžné. Neříká, jestli je řeka sjízdná. " +
  "Stav se načítá jednou denně, aktuální hodnotu najdete u ČHMÚ.";
export const NO_DATA_HEADLINE = "Aktuální data o řekách nejsou k dispozici";

/** Which state the headline names on a tie: high, usual, low. */
const HEADLINE_ORDER = ["high", "usual", "low"] as const;

export function buildRiverView(rivers: Rivers, now: Date): RiverView {
  const counts: RiverView["counts"] = {
    low: 0,
    usual: 0,
    high: 0,
    "no-comparison": 0,
    stale: 0,
    flood: 0,
  };
  const gauges = rivers.gauges.map((gauge): ViewGauge => {
    const stale = isStale(gauge.reading?.measuredAt ?? null, now);
    const shown: ShownState = stale ? "stale" : gauge.state;
    // A gauge without current data carries no flood stage (river-status spec).
    const floodStage = stale ? null : gauge.floodStage;
    counts[shown] += 1;
    if (floodStage !== null) counts.flood += 1;
    return { ...gauge, floodStage, shown };
  });

  const compared = counts.low + counts.usual + counts.high;
  let top: (typeof HEADLINE_ORDER)[number] = "high";
  for (const state of HEADLINE_ORDER) if (counts[state] > counts[top]) top = state;
  const headlineCount = compared === 0 ? null : `${counts[top]} z ${compared}`;
  const headline =
    headlineCount === null
      ? NO_DATA_HEADLINE
      : `Na ${headlineCount} stanic je ${STATE_LABEL[top].toLowerCase()}`;

  return { gauges, counts, headline, headlineCount, collectedAt: rivers.collectedAt };
}

/** Whether a gauge passes the filter. */
export const matchesFilter = (gauge: ViewGauge, filter: RiverFilter | null) =>
  filter === null || (filter === "flood" ? gauge.floodStage !== null : gauge.shown === filter);

/** "Sázava – Kácov: Běžný průtok", with the flood stage when the gauge carries one. */
export function gaugeAria(gauge: ViewGauge): string {
  const stage = gauge.floodStage === null ? "" : `, ${gauge.floodStage}. povodňový stupeň`;
  return `${gauge.river} – ${gauge.name}: ${STATE_LABEL[gauge.shown]}${stage}`;
}

/** "1 stanice", "3 stanice", "9 stanic" */
export function stationsText(count: number): string {
  return `${count}${NBSP}${count >= 1 && count <= 4 ? "stanice" : "stanic"}`;
}

const MINUS = "−";
/** Three significant digits, as ČHMÚ gives its usual flows; never fewer than whole numbers. */
const flowDecimals = (value: number) => {
  const size = Math.abs(value);
  return size >= 100 ? 0 : size >= 10 ? 1 : size >= 1 ? 2 : 3;
};
const signed = (text: string) => text.replace("-", MINUS);

/** "2,66 m³/s" */
export const flowText = (value: number) =>
  `${signed(czNumber(value, flowDecimals(value)))}${NBSP}m³/s`;

/** "103 cm"; a decimal only where the gauge reports one. */
export const levelText = (value: number) =>
  `${signed(czNumber(value, Number.isInteger(value) ? 0 : 1))}${NBSP}cm`;

/** What a list row shows: the flow, or the level when the gauge has no flow. */
export function readingText(gauge: ViewGauge): string {
  const reading = gauge.reading;
  if (reading?.flow !== null && reading?.flow !== undefined) return flowText(reading.flow);
  if (reading?.level !== null && reading?.level !== undefined) return levelText(reading.level);
  return "–";
}

/** "↗ +4 cm", "↘ −0,12 m³/s", "beze změny" under 1 cm or 0,005 m³/s, "neznámá" without a value. */
export function changeText(change: number | null, of: "flow" | "level"): string {
  if (change === null) return "neznámá";
  if (Math.abs(change) < (of === "flow" ? 0.005 : 1)) return "beze změny";
  const size = Math.abs(change);
  const number =
    of === "flow"
      ? `${czNumber(size, size >= 100 ? 0 : size >= 10 ? 1 : 2)}${NBSP}m³/s`
      : `${czNumber(size, Number.isInteger(size) ? 0 : 1)}${NBSP}cm`;
  return change > 0 ? `↗ +${number}` : `↘ ${MINUS}${number}`;
}

/** "Aspoň tolik vody tu teče asi 255 dní v roce." */
export function daysSentence(flow: number, curve: [number, number][]): string {
  const days = daysAtLeast(flow, curve);
  if (days.kind === "under-30") return "Aspoň tolik vody tu teče méně než 30 dní v roce.";
  if (days.kind === "all-year") return "Aspoň tolik vody tu teče skoro celý rok.";
  return `Aspoň tolik vody tu teče asi ${days.days} dní v roce.`;
}

/** "2. povodňový stupeň podle ČHMÚ v čase měření" */
export const floodText = (stage: 1 | 2 | 3) =>
  `${stage}. povodňový stupeň podle ČHMÚ v čase měření`;
