/**
 * The Povodí's half of the river test data: the registry and the saved readings in
 * test/fixtures/rivers-povodi.json, moved so that the newest one is from `newest`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BuildRiversInput } from "../src/derive/rivers.ts";
import { PovodiReadingsSchema, PovodiRegistrySchema } from "../src/shared/povodi.ts";
import { PaddlingListSchema } from "../src/shared/rivers.ts";

const root = join(import.meta.dirname, "..");
const json = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8")) as unknown;

export function fixturePovodi(newest: string): NonNullable<BuildRiversInput["povodi"]> {
  const saved = PovodiReadingsSchema.parse(json("test/fixtures/rivers-povodi.json"));
  const last = Math.max(...Object.values(saved.gauges).map((g) => Date.parse(g.measuredAt)));
  const moved = (iso: string) =>
    new Date(Date.parse(iso) + Date.parse(newest) - last).toISOString();
  return {
    registry: PovodiRegistrySchema.parse(json("registry/povodi-gauges.json")),
    readings: {
      ...saved,
      gauges: Object.fromEntries(
        Object.entries(saved.gauges).map(([key, g]) => [
          key,
          { ...g, measuredAt: moved(g.measuredAt) },
        ]),
      ),
    },
    paddling: PaddlingListSchema.parse(json("registry/paddling-rivers.json")),
  };
}
