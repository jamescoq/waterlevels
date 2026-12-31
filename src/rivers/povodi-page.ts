/**
 * Parser of the Povodí's river overview page (Prehled.aspx under "SaP", stavy a průtoky): one
 * row per gauge with the newest level and flow, the mean flow and the drought limit Q355.
 *
 * The same software as the reservoir portals, with another table. As there, columns are found by
 * their headings and an unknown table throws a LayoutError. A cell that cannot be read costs only
 * its own gauge.
 */
import * as cheerio from "cheerio";
import { LayoutError } from "../scraper/portals/mge.ts";
import { NOT_DEFINED, parsePragueDateTime, parseZoneCell } from "../shared/czech.ts";

export interface RiverOverviewRow {
  /** The portal's station number, e.g. "OTTO" or "1026". */
  id: string;
  oid: string;
  name: string;
  river: string;
  /** cm above the gauge's zero. */
  level: number | null;
  /** m³/s */
  flow: number | null;
  /**
   * Prague time with offset, of the flow, or of the level when there is no flow. The level may be
   * up to an hour from the flow.
   */
  measuredAt: string | null;
  /** Qa, m³/s. */
  meanFlow: number | null;
  /** The flow exceeded on 355 days a year, m³/s. */
  q355: number | null;
  note: string;
  /** The first cell that could not be read and why; the row then has no reading. */
  unreadable: string | null;
}

const HEADINGS = {
  Stanice: "name",
  Tok: "river",
  Graf: "chart",
  "vodní stav": "level",
  průtok: "flow",
  Qa: "meanFlow",
  Q355: "q355",
  Poznámka: "note",
} as const;
type Column = (typeof HEADINGS)[keyof typeof HEADINGS];

/** Its two sub-headings, "vodní stav" and "průtok", stand in the next header row. */
const NEWEST = "Poslední naměřený";
/** How far a station's clock may run ahead of the page's before its hour means yesterday. */
const CLOCK_TOLERANCE_MS = 15 * 60_000;
/** Povodí Ohře's flows run ten minutes behind their levels; a larger gap is not one reading. */
const MAX_LEVEL_GAP_MS = 3600_000;
const DAY_MS = 24 * 3600_000;

const clean = (text: string) => text.replace(/[\s\u00a0]+/g, " ").trim();

/**
 * The page gives only "11:10" for a value of its own day, and adds the date, "30.12.2026", to an
 * older one; `clock` is the time the page was made.
 */
export function measuredAt(hour: string, clock: string, date: string | null = null): string {
  if (date !== null) return parsePragueDateTime(`${date} ${hour}`)!;
  const now = Date.parse(clock);
  const onDay = (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    return parsePragueDateTime(`${d}.${m}.${y} ${hour}`)!;
  };
  const today = clock.slice(0, 10);
  const candidate = onDay(today);
  if (Date.parse(candidate) <= now + CLOCK_TOLERANCE_MS) return candidate;
  return onDay(new Date(Date.parse(`${today}T12:00:00Z`) - DAY_MS).toISOString().slice(0, 10));
}

const READING =
  /^(.*?)(?:\s*(\*))?(?:\s*\(\s*(\d{1,2}:\d{2})\s*\)(?:\s*(\d{1,2}\.\d{1,2}\.\d{4}))?)?$/;

interface Reading {
  value: number | null;
  hour: string | null;
  date: string | null;
}
const NO_READING: Reading = { value: null, hour: null, date: null };

/**
 * "52,90 ( 11:00 )", "9 ( 14:30 )30.12.2026", "—", "" or, in metres above sea level,
 * "225,40 * ( 11:00 )".
 */
function readingOf(text: string): Reading {
  const [, number = "", metres, hour = null, date = null] = READING.exec(text) ?? [];
  const value = parseZoneCell(number);
  if (value === null || value === NOT_DEFINED || metres) return NO_READING;
  return { value, hour, date };
}

/** A mean flow or a drought limit of 0,000 stands for "not known" on these pages. */
function usualFlow(text: string): number | null {
  const value = parseZoneCell(text);
  return value === NOT_DEFINED || value === null || value <= 0 ? null : value;
}

export function parseRiverOverview(html: string): RiverOverviewRow[] {
  const $ = cheerio.load(html);
  const links = $('a[href*="Mereni.aspx"]');
  if (links.length === 0) throw new LayoutError("river overview: no stations");
  const clockText = clean($("#SkryteDatumLbl").text()).replace(/(\d{1,2}:\d{2}):\d{2}$/, "$1");
  if (clockText === "") throw new LayoutError("river overview: the page's clock is missing");
  let clock: string;
  try {
    clock = parsePragueDateTime(clockText)!;
  } catch (err) {
    throw new LayoutError(`river overview, clock: ${(err as Error).message}`);
  }

  const table = links.first().closest("table");
  const headings = (row: ReturnType<typeof table.find>) =>
    row
      .children("th")
      .toArray()
      .map((th) => clean($(th).text()));
  const headerRow = table
    .find("tr")
    .filter((_, tr) => headings($(tr)).includes("Stanice"))
    .first();
  if (headerRow.length === 0) throw new LayoutError('river overview: no heading "Stanice"');
  const newest = headings(headerRow.next("tr"));
  const columns = headings(headerRow)
    .flatMap((heading) => (heading === NEWEST ? newest : [heading]))
    .map((heading): Column => {
      const column = (HEADINGS as Record<string, Column>)[heading];
      if (!column) throw new LayoutError(`river overview: unknown column heading "${heading}"`);
      return column;
    });
  for (const needed of Object.values(HEADINGS)) {
    if (columns.filter((c) => c === needed).length !== 1) {
      throw new LayoutError(`river overview: not exactly one ${needed} column`);
    }
  }

  const rows: RiverOverviewRow[] = [];
  table.find("tr").each((_, tr) => {
    const link = $(tr).find('a.odkazNaStaniciVPrehledu, td:first-child a[href*="Mereni.aspx"]');
    if (link.length === 0) return;
    const name = clean(link.first().text());
    const cells = $(tr)
      .children("td")
      .toArray()
      .map((td) => clean($(td).text()));
    if (cells.length !== columns.length) {
      throw new LayoutError(`${name}: ${cells.length} cells for ${columns.length} columns`);
    }
    const params = new URLSearchParams((link.first().attr("href") ?? "").split("?")[1] ?? "");
    const id = params.get("id");
    const oid = params.get("oid");
    if (!id || !oid) throw new LayoutError(`${name}: detail link without id and oid`);

    let unreadable: string | null = null;
    const read = <T>(column: Column, parse: (text: string) => T, otherwise: T): T => {
      try {
        return parse(cells[columns.indexOf(column)]!);
      } catch (err) {
        unreadable ??= `${name}, ${column}: ${(err as Error).message}`;
        return otherwise;
      }
    };
    const level = read("level", readingOf, NO_READING);
    const flow = read("flow", readingOf, NO_READING);
    // A value without an hour, or with one that does not exist, is no reading.
    const timeOf = (reading: typeof flow) => {
      if (reading.value === null || reading.hour === null) return null;
      try {
        return measuredAt(reading.hour, clock, reading.date);
      } catch {
        return null;
      }
    };
    const flowTime = timeOf(flow);
    const levelTime = timeOf(level);
    // One time for the row, the flow's.
    const together =
      levelTime !== null &&
      (flowTime === null ||
        Math.abs(Date.parse(levelTime) - Date.parse(flowTime)) <= MAX_LEVEL_GAP_MS);
    const meanFlow = read("meanFlow", usualFlow, null);
    const q355 = read("q355", usualFlow, null);
    const note = cells[columns.indexOf("note")]!;
    const readable = unreadable === null;
    rows.push({
      id,
      oid,
      name,
      river: cells[columns.indexOf("river")]!,
      level: readable && together ? level.value : null,
      flow: readable && flowTime !== null ? flow.value : null,
      measuredAt: readable ? (flowTime ?? levelTime) : null,
      meanFlow,
      q355,
      note: note === name ? "" : note,
      unreadable,
    });
  });
  return rows;
}

const STAGE = /^([123])\. stupeň povodňové aktivity$/;
const STAGE_VALUE = /^(\S+)\s*(\[.*\])$/;

export type FloodLevels = [number | null, number | null, number | null];

/**
 * The levels of the three flood stages, in cm, from a gauge's own page (Mereni.aspx); null when
 * the Povodí sets none. The row of the extreme flood, a fourth one, is left out.
 */
export function parseFloodStages(html: string): FloodLevels | null {
  const $ = cheerio.load(html);
  const stages: FloodLevels = [null, null, null];
  let found = 0;
  $("tr").each((_, tr) => {
    const cells = $(tr)
      .children("td")
      .toArray()
      .map((td) => clean($(td).text()));
    const stage = STAGE.exec(cells[0] ?? "");
    if (!stage) return;
    const [, number = "", unit = ""] = STAGE_VALUE.exec(cells[1] ?? "") ?? [];
    const value = parseZoneCell(number);
    const level = value === NOT_DEFINED ? null : value;
    // A gauge read in metres above sea level has that unit even where no stage is set.
    if (unit !== "[cm]" && (level !== null || unit !== "[m n.m.]")) {
      throw new LayoutError(`flood stage in ${unit || "no unit"}, not [cm]`);
    }
    stages[Number(stage[1]) - 1] = level;
    found += 1;
  });
  if (found !== 3) throw new LayoutError(`gauge page: ${found} flood stages instead of 3`);
  return stages.every((stage) => stage === null) ? null : stages;
}
