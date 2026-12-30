/** rivers.json built from the registries and the saved collections in test/fixtures, as read shortly after ČHMÚ's. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fixturePovodi } from "./povodi-fixture.ts";
import { buildRivers } from "../src/derive/rivers.ts";
import { RiverReadingsSchema, RiverRegistrySchema, type Rivers } from "../src/shared/rivers.ts";

const root = join(import.meta.dirname, "..");
const json = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8")) as unknown;

/** Half an hour after the saved collection. */
export const RIVERS_NOW = new Date("2026-12-29T11:00:00Z");

export function fixtureRivers(): Rivers {
  return buildRivers({
    registry: RiverRegistrySchema.parse(json("registry/rivers.json")),
    readings: RiverReadingsSchema.parse(json("test/fixtures/rivers-latest.json")),
    povodi: fixturePovodi("2026-12-29T10:20:00Z"),
    now: RIVERS_NOW,
  });
}
