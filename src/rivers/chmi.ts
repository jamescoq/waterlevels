/**
 * Parsers of ČHMÚ's open hydrological data (https://opendata.chmi.cz/hydrology/, CC BY 4.0):
 * the two gauge lists, a gauge's flow-duration curve and a gauge's values of the day.
 * Each takes the parsed JSON and throws when the file has another shape.
 */
import { z } from "zod";
import type { RiverGauge, RiverReading } from "../shared/rivers.ts";

export const CHMI_HYDROLOGY = "https://opendata.chmi.cz/hydrology/";
export const chmiUrls = {
  robots: "https://opendata.chmi.cz/robots.txt",
  gaugeList: `${CHMI_HYDROLOGY}now/metadata/meta1.json`,
  gaugeDetails: `${CHMI_HYDROLOGY}now/metadata/meta3.json`,
  reading: (objId: string) => `${CHMI_HYDROLOGY}now/data/${objId}.json`,
  curve: (objId: string) =>
    `${CHMI_HYDROLOGY}characteristic/data/hydrological_characteristic/CHAR_MDQ_${objId}.json`,
} as const;

/** A gauge as ČHMÚ's list gives it. */
export interface ChmiGauge {
  objId: string;
  /** ČHMÚ's station number (DBC). */
  id: string;
  name: string;
  /** Empty where ČHMÚ gives none. */
  river: string;
  lat: number;
  lon: number;
  flood: RiverGauge["flood"];
}

const TableSchema = z.object({
  data: z.object({
    data: z.object({ header: z.string(), values: z.array(z.array(z.unknown())) }),
  }),
});

/** Rows of a metadata file as objects; throws when a needed column is missing. */
function tableRows(file: unknown, needed: readonly string[]): Record<string, unknown>[] {
  const { header, values } = TableSchema.parse(file).data.data;
  const columns = header.split(",");
  const missing = needed.filter((name) => !columns.includes(name));
  if (missing.length > 0) throw new Error(`ČHMÚ's list lacks the column ${missing.join(", ")}`);
  return values.map((row) => Object.fromEntries(columns.map((name, i) => [name, row[i]])));
}

const text = z.string().transform((s) => s.trim());
const optionalNumber = z
  .number()
  .nullish()
  .transform((n) => (n === undefined || !Number.isFinite(n) ? null : n));

const GaugeRowSchema = z.object({
  objID: z.string().min(1),
  DBC: z.string().min(1),
  STATION_NAME: text,
  STREAM_NAME: text.nullish().transform((s) => s ?? ""),
  GEOGR1: z.number(),
  GEOGR2: z.number(),
  SPA_TYP: z.string().nullish(),
  SPA1H: optionalNumber,
  SPA2H: optionalNumber,
  SPA3H: optionalNumber,
  SPA1Q: optionalNumber,
  SPA2Q: optionalNumber,
  SPA3Q: optionalNumber,
});

/** now/metadata/meta1.json */
export function parseGaugeList(meta1: unknown): ChmiGauge[] {
  const rows = tableRows(meta1, Object.keys(GaugeRowSchema.shape));
  return rows.map((raw) => {
    const row = GaugeRowSchema.parse(raw);
    const by = row.SPA_TYP === "H" ? "level" : row.SPA_TYP === "Q" ? "flow" : null;
    const stages: [number | null, number | null, number | null] =
      by === "flow" ? [row.SPA1Q, row.SPA2Q, row.SPA3Q] : [row.SPA1H, row.SPA2H, row.SPA3H];
    return {
      objId: row.objID,
      id: row.DBC,
      name: row.STATION_NAME,
      river: row.STREAM_NAME,
      lat: row.GEOGR1,
      lon: row.GEOGR2,
      flood: by !== null && stages.some((s) => s !== null) ? { by, stages } : null,
    };
  });
}

const DetailRowSchema = z.object({
  objID: z.string().min(1),
  HLGP4: z
    .string()
    .nullish()
    .transform((s) => s ?? ""),
  QA: optionalNumber,
  WWW_CHMI: z
    .string()
    .nullish()
    .transform((s) => s ?? ""),
});

export interface ChmiGaugeDetails {
  /** Hydrological order number, e.g. "1-09-03-0130"; empty where ČHMÚ gives none. */
  hlgp4: string;
  /** Mean yearly flow in m³/s. */
  qa: number | null;
  url: string;
}

/** now/metadata/meta3.json, by objID. */
export function parseGaugeDetails(meta3: unknown): Map<string, ChmiGaugeDetails> {
  const rows = tableRows(meta3, Object.keys(DetailRowSchema.shape));
  return new Map(
    rows.map((raw) => {
      const row = DetailRowSchema.parse(raw);
      return [row.objID, { hlgp4: row.HLGP4, qa: row.QA, url: row.WWW_CHMI }];
    }),
  );
}

const CurveFileSchema = z.object({
  charList: z.array(
    z.object({
      charType: z.string(),
      Qa: optionalNumber,
      charData: z.object({
        data: z.object({ values: z.array(z.tuple([z.number(), z.number()])) }),
      }),
    }),
  ),
});

export interface ChmiCurve {
  meanFlow: number | null;
  /** [days, flow], fewest days first. */
  curve: [number, number][];
}

/** characteristic/…/CHAR_MDQ_{objID}.json; null when it holds no flow-duration curve. */
export function parseCurve(mdq: unknown): ChmiCurve | null {
  const entry = CurveFileSchema.parse(mdq).charList.find((c) => c.charType === "QM");
  if (!entry) return null;
  const curve = entry.charData.data.values
    .filter(([days, flow]) => Number.isInteger(days) && days > 0 && flow >= 0)
    .sort((a, b) => a[0] - b[0]);
  if (curve.length < 2) return null;
  return { meanFlow: entry.Qa !== null && entry.Qa > 0 ? entry.Qa : null, curve };
}

const ReadingFileSchema = z.object({
  objList: z.array(
    z.object({
      tsList: z.array(
        z.object({
          tsConID: z.string(),
          tsData: z.array(
            z.object({
              dt: z.iso.datetime(),
              value: z.number().nullish(),
              affected: z.number().nullish(),
            }),
          ),
        }),
      ),
    }),
  ),
});

const MINUTE = 60_000;
/** A series that ends this much before the other one is not the gauge's current value. */
export const MAX_SERIES_LAG_MINUTES = 60;
export const CHANGE_HOURS = 3;
export const CHANGE_TOLERANCE_MINUTES = 30;

interface Value {
  time: number;
  value: number;
  affected: boolean;
}

function seriesValues(
  file: z.infer<typeof ReadingFileSchema>,
  id: "H" | "Q",
  valid: (value: number) => boolean,
): Value[] {
  const values: Value[] = [];
  for (const obj of file.objList) {
    for (const series of obj.tsList) {
      if (series.tsConID !== id) continue;
      for (const point of series.tsData) {
        const { value } = point;
        if (value === null || value === undefined || !Number.isFinite(value) || !valid(value)) {
          continue;
        }
        values.push({ time: Date.parse(point.dt), value, affected: (point.affected ?? 0) !== 0 });
      }
    }
  }
  return values.sort((a, b) => a.time - b.time);
}

/** The last value minus the value nearest to 3 hours before it, within 30 minutes of that. */
function changeBefore(values: Value[]): number | null {
  const last = values.at(-1);
  if (!last) return null;
  const target = last.time - CHANGE_HOURS * 60 * MINUTE;
  let best: Value | null = null;
  for (const v of values) {
    const distance = Math.abs(v.time - target);
    if (distance > CHANGE_TOLERANCE_MINUTES * MINUTE) continue;
    if (!best || distance < Math.abs(best.time - target)) best = v;
  }
  return best ? Math.round((last.value - best.value) * 1e5) / 1e5 : null;
}

/**
 * now/data/{objID}.json: the newest level (series H, cm) and flow (series Q, m³/s) of the day.
 * Forecasts and water temperature are ignored. Null when the file holds no value.
 */
export function parseReading(now: unknown): RiverReading | null {
  const file = ReadingFileSchema.parse(now);
  let levels = seriesValues(file, "H", () => true);
  let flows = seriesValues(file, "Q", (value) => value >= 0);
  const newest = Math.max(levels.at(-1)?.time ?? -Infinity, flows.at(-1)?.time ?? -Infinity);
  if (newest === -Infinity) return null;

  const current = (values: Value[]) => {
    const last = values.at(-1);
    return last && newest - last.time <= MAX_SERIES_LAG_MINUTES * MINUTE ? values : [];
  };
  levels = current(levels);
  flows = current(flows);
  const level = levels.at(-1);
  const flow = flows.at(-1);
  return {
    measuredAt: new Date(newest).toISOString(),
    flow: flow?.value ?? null,
    level: level?.value ?? null,
    flowChange3h: changeBefore(flows),
    levelChange3h: changeBefore(levels),
    affected: (level?.affected ?? false) || (flow?.affected ?? false),
  };
}
