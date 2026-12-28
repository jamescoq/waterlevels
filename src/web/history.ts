/** The fill-history chart's geometry and texts (station-detail spec, "Fill history"). */
import { czNumber, NBSP } from "./format.ts";
import type { History } from "../shared/history.ts";

export interface ChartPoint {
  /** YYYY-MM-DD */
  date: string;
  /** Published fill in %. */
  value: number;
  /** Percent of the plot's width and height, from the top left. */
  x: number;
  y: number;
}

const SUMMARY_DAYS = 30;

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const daysBetween = (a: ChartPoint, b: ChartPoint) => dayNumber(b.date) - dayNumber(a.date);

/** The measured days on the plot; none when there are fewer than two, too few for a line. */
export function chartPoints({ dates, fillPct }: History): ChartPoint[] {
  if (dates.length < 2) return [];
  const first = dayNumber(dates[0]!);
  const span = dayNumber(dates.at(-1)!) - first;
  return dates.map((date, i) => {
    const value = fillPct[i]!;
    return {
      date,
      value,
      x: ((dayNumber(date) - first) / span) * 100,
      y: 100 - Math.min(100, Math.max(0, value)),
    };
  });
}

/** SVG paths: the line through neighbouring days, and the bridges over days without data. */
export function segments(points: ChartPoint[]): { measured: string; gaps: string } {
  const at = (p: ChartPoint) => `${p.x},${p.y}`;
  let measured = "";
  let gaps = "";
  points.forEach((p, i) => {
    const previous = points[i - 1];
    const next = points[i + 1];
    const joined = previous !== undefined && daysBetween(previous, p) === 1;
    if (joined) measured += `L${at(p)}`;
    else {
      measured += `M${at(p)}`;
      if (previous) gaps += `M${at(previous)}L${at(p)}`;
      // A day between two gaps: a line of no length, which the round cap draws as a dot.
      if (!next || daysBetween(p, next) !== 1) measured += `L${at(p)}`;
    }
  });
  return { measured, gaps };
}

/** Index of the measured day closest to `x` (percent of the plot's width). */
export function nearestIndex(points: ChartPoint[], x: number): number {
  let best = 0;
  points.forEach((p, i) => {
    if (Math.abs(p.x - x) < Math.abs(points[best]!.x - x)) best = i;
  });
  return best;
}

/** "23. 11.", or "23. 11. 2026" with the year. */
export function axisDate(date: string, withYear: boolean): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day}.${NBSP}${month}.${withYear ? `${NBSP}${year}` : ""}`;
}

export const spansYears = (points: ChartPoint[]) =>
  points[0]?.date.slice(0, 4) !== points.at(-1)?.date.slice(0, 4);

const pct = (value: number) => `${czNumber(value, 1)}${NBSP}%`;

/** "15. 12. 2026: 23,9 %" */
export const readingText = (p: ChartPoint) => `${axisDate(p.date, true)}: ${pct(p.value)}`;

function pointsText(change: number): string {
  const n = Math.round(Math.abs(change));
  if (n === 0) return "beze změny";
  const unit = n === 1 ? "procentní bod" : n < 5 ? "procentní body" : "procentních bodů";
  return `${change < 0 ? "−" : "+"}${n}${NBSP}${unit}`;
}

/**
 * The change over the last 30 days, or over the part of them that has data, in which case the
 * period is named. Null when the last day is the only one in that period.
 *
 * @param current the last day is today's data, so "Za 30 dní" can be said without a date
 */
export function summaryText(points: ChartPoint[], current: boolean): string | null {
  const last = points.at(-1);
  const base = points.find((p) => daysBetween(p, last!) <= SUMMARY_DAYS);
  if (!last || !base || base === last) return null;
  const change = pointsText(last.value - base.value);
  if (current && daysBetween(base, last) === SUMMARY_DAYS) {
    return `Za ${SUMMARY_DAYS}${NBSP}dní: ${change}`;
  }
  const withYear = spansYears([base, last]);
  return `Od ${axisDate(base.date, withYear)} do ${axisDate(last.date, withYear)}: ${change}`;
}

/** The lowest and highest day, for screen readers. */
export function extremesText(points: ChartPoint[]): string {
  const day = (p: ChartPoint) => `${pct(p.value)} (${axisDate(p.date, true)})`;
  const low = points.reduce((a, b) => (b.value < a.value ? b : a));
  const high = points.reduce((a, b) => (b.value > a.value ? b : a));
  return `Nejméně ${day(low)}, nejvíce ${day(high)}.`;
}
