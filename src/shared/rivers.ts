/**
 * Schemas of the river files (add-river-map change): the hand-kept list of paddling rivers, the
 * generated gauge registry, the daily readings on the data branch, and the file the site reads.
 */
import { z } from "zod";
import { AREAS, MAP_FRAME, type Area } from "./areas.ts";
import { PovodiCodeSchema } from "./povodi.ts";

export { GAUGE_PARAM, NO_RIVER_NAME, RIVERS_PATH, gaugeSlug } from "./pages.ts";

/** The area each gauge belongs to: the basin menu's five. A navigation aid only. */
export const RIVER_AREAS = AREAS;
export type RiverArea = Area;
/** The frame the gauges' x and y are in. */
export const RIVER_FRAME = MAP_FRAME;

/** registry/paddling-rivers.json: decides only which gauges show first on the map. */
export const PaddlingListSchema = z
  .object({
    schemaVersion: z.literal(1),
    rivers: z.array(
      z
        .object({
          /** The river's name as ČHMÚ writes it. */
          river: z.string().min(1),
          /** Needed when ČHMÚ has several rivers of this name: the gauges of the one meant. */
          gauges: z.array(z.string().min(1)).min(1).optional(),
          /** The gauge shown first; otherwise the one with the largest mean flow. */
          first: z.string().min(1).optional(),
        })
        .strict(),
    ),
  })
  .strict();
export type PaddlingList = z.infer<typeof PaddlingListSchema>;

const curvePoint = z.tuple([z.number().int().positive(), z.number().nonnegative()]);
const threshold = z.number().nullable();

export const RiverGaugeSchema = z
  .object({
    /** ČHMÚ's station number (DBC), e.g. "001000". */
    id: z.string().min(1),
    /** The name of the gauge's files at ČHMÚ, e.g. "0-203-1-001000". */
    objId: z.string().min(1),
    /** Address of the gauge on the site: /reky/?vodocet={slug}. */
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    river: z.string().min(1),
    name: z.string().min(1),
    area: z.enum(RIVER_AREAS),
    lat: z.number(),
    lon: z.number(),
    /** Position in the 880 px map frame (shared/projection.ts). */
    x: z.number(),
    y: z.number(),
    /** The gauge's page at ČHMÚ. */
    url: z.url().nullable(),
    /** Mean yearly flow in m³/s. */
    meanFlow: z.number().positive().nullable(),
    /** Flow exceeded on that many days of an average year, most days last. */
    curve: z.array(curvePoint).min(2).nullable(),
    /** ČHMÚ's thresholds of flood stages 1–3, in cm or m³/s. */
    flood: z
      .object({ by: z.enum(["level", "flow"]), stages: z.tuple([threshold, threshold, threshold]) })
      .strict()
      .nullable(),
    /** Order of importance on the map, 0 first; unique. */
    rank: z.number().int().nonnegative(),
  })
  .strict();
export type RiverGauge = z.infer<typeof RiverGaugeSchema>;

export const RiverRegistrySchema = z
  .object({
    schemaVersion: z.literal(1),
    builtAt: z.iso.datetime(),
    gauges: z.array(RiverGaugeSchema),
  })
  .strict();
export type RiverRegistry = z.infer<typeof RiverRegistrySchema>;

export const RiverReadingSchema = z
  .object({
    measuredAt: z.iso.datetime(),
    /** m³/s */
    flow: z.number().nonnegative().nullable(),
    /** cm */
    level: z.number().nullable(),
    /** Change over the 3 hours before measuredAt. */
    flowChange3h: z.number().nullable(),
    levelChange3h: z.number().nullable(),
    /** ČHMÚ's flag on the value, e.g. ice or works in the channel. */
    affected: z.boolean(),
  })
  .strict();
export type RiverReading = z.infer<typeof RiverReadingSchema>;

/** rivers/latest.json on the data branch. */
export const RiverReadingsSchema = z
  .object({
    schemaVersion: z.literal(1),
    collectedAt: z.iso.datetime(),
    /** By gauge id. */
    gauges: z.record(z.string(), RiverReadingSchema),
    /** Gauge ids whose reading was carried over from the previous file. */
    kept: z.array(z.string()),
    /** objIDs in ČHMÚ's list that the registry lacks; not published. */
    unregistered: z.array(z.string()),
  })
  .strict();
export type RiverReadings = z.infer<typeof RiverReadingsSchema>;

export const RATED_STATES = ["low", "usual", "high"] as const;
export type RatedState = (typeof RATED_STATES)[number];
/** State as the build knows it; the browser adds "stale" against its own clock. */
export type BuiltState = RatedState | "no-comparison";

export const RiversGaugeSchema = RiverGaugeSchema.omit({
  objId: true,
  lat: true,
  lon: true,
  rank: true,
})
  .extend({
    /** Who runs the gauge; url is its page there. */
    source: z.enum(["chmi", ...PovodiCodeSchema.options]),
    reading: RiverReadingSchema.nullable(),
    /** Set when ČHMÚ gives no flow and the reading's flow comes from the Povodí instead. */
    flowFrom: z
      .object({
        source: PovodiCodeSchema,
        url: z.url().nullable(),
        /** Time of the flow; the reading's own time then belongs to the level. */
        measuredAt: z.iso.datetime(),
        /** Whether the level is from there too, that is the whole reading. */
        level: z.boolean(),
      })
      .strict()
      .optional(),
    /** Limits of the usual flow estimated from the Povodí's numbers, for a gauge without a curve. */
    estimate: z
      .object({ low: z.number(), high: z.number(), source: PovodiCodeSchema })
      .strict()
      .optional(),
    state: z.enum([...RATED_STATES, "no-comparison"]),
    floodStage: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
  })
  .strict();

/** public/data/rivers.json; gauges in rank order. */
export const RiversSchema = z
  .object({
    schemaVersion: z.literal(1),
    builtAt: z.iso.datetime(),
    /** Time of the last successful river collection. */
    collectedAt: z.iso.datetime().nullable(),
    gauges: z.array(RiversGaugeSchema),
  })
  .strict();
export type Rivers = z.infer<typeof RiversSchema>;
