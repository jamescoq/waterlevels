/**
 * /data/history/{station id}.json: a station's storage fill per measured day, built from all
 * snapshots (add-fill-history, design.md). Loaded by the browser when the station's card opens.
 */
import { z } from "zod";

export const HistorySchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string(),
    /** Prague dates of the measurements (YYYY-MM-DD), oldest first; days without one are absent. */
    dates: z.array(z.iso.date()),
    /** Storage fill in % as published (can exceed 100), one per date. */
    fillPct: z.array(z.number()),
  })
  .strict()
  .refine((h) => h.dates.length === h.fillPct.length, "dates and fillPct differ in length");

export type History = z.infer<typeof HistorySchema>;

/** Path of a station's history under the site's root. */
export const historyPath = (id: string) => `data/history/${id}.json`;
