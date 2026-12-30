/**
 * Schemas of the Povodí's river gauges (add-povodi-gauges change): the hand-checked registry
 * and the daily readings on the data branch.
 */
import { z } from "zod";

/** In the order the pages are read. */
export const PovodiCodeSchema = z.enum(["pla", "pvl", "pmo", "pod", "poh"]);
export type PovodiCode = z.infer<typeof PovodiCodeSchema>;

const station = {
  source: PovodiCodeSchema,
  /** The portal's station number and operating unit; together they make the page's address. */
  id: z.string().min(1),
  oid: z.string().min(1),
};
const usualFlows = {
  /** Mean yearly flow and the flow exceeded on 355 days a year, m³/s; null when not given. */
  meanFlow: z.number().positive().nullable(),
  q355: z.number().positive().nullable(),
};
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

/** The same place as a ČHMÚ gauge. */
const PovodiPairSchema = z
  .object({
    ...station,
    /** Address of the ČHMÚ gauge in registry/rivers.json. */
    gauge: slug,
    ...usualFlows,
    /** Why the pair is right although the mean flows are 30 % or more apart. */
    reason: z.string().min(1).optional(),
  })
  .strict();
export type PovodiPair = z.infer<typeof PovodiPairSchema>;

/** A gauge ČHMÚ does not have. */
const PovodiGaugeSchema = z
  .object({
    ...station,
    slug,
    river: z.string().min(1),
    name: z.string().min(1),
    lat: z.number(),
    lon: z.number(),
    /**
     * Where the place comes from: the Ministry of Agriculture's layer of hydrological stations,
     * the river's line in OpenStreetMap next to the village the gauge is named after, or the dam.
     */
    place: z.enum(["mze", "river", "dam"]),
    ...usualFlows,
    /** Levels of flood stages 1–3 in cm. */
    flood: z
      .tuple([z.number().nullable(), z.number().nullable(), z.number().nullable()])
      .nullable(),
  })
  .strict();
export type PovodiGauge = z.infer<typeof PovodiGaugeSchema>;

/** registry/povodi-gauges.json */
export const PovodiRegistrySchema = z
  .object({
    schemaVersion: z.literal(1),
    /** When the numbers were last read from the portals. */
    builtAt: z.iso.datetime(),
    pairs: z.array(PovodiPairSchema),
    gauges: z.array(PovodiGaugeSchema),
    /** Known and left out on purpose. */
    ignored: z.array(z.object({ ...station, reason: z.string().min(1) }).strict()),
  })
  .strict();
export type PovodiRegistry = z.infer<typeof PovodiRegistrySchema>;

export const PovodiReadingSchema = z
  .object({
    measuredAt: z.iso.datetime(),
    /** m³/s */
    flow: z.number().nonnegative().nullable(),
    /** cm */
    level: z.number().nullable(),
  })
  .strict();
export type PovodiReading = z.infer<typeof PovodiReadingSchema>;

/** Key of a station in rivers/povodi.json, e.g. "pla-10". */
export const povodiKey = (station: { source: PovodiCode; id: string }) =>
  `${station.source}-${station.id}`;

/** rivers/povodi.json on the data branch. */
export const PovodiReadingsSchema = z
  .object({
    schemaVersion: z.literal(1),
    /** Time of each Povodí's last successful reading; one never read is missing. */
    sources: z.partialRecord(PovodiCodeSchema, z.iso.datetime()),
    /** By povodiKey. */
    gauges: z.record(z.string(), PovodiReadingSchema),
  })
  .strict();
export type PovodiReadings = z.infer<typeof PovodiReadingsSchema>;
