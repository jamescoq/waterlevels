/** Who measures a river gauge. Without zod, so the page can load it. */
import type { PovodiCode } from "./povodi.ts";

export type RiverSource = "chmi" | PovodiCode;

export const RIVER_SOURCE_NAME: Record<RiverSource, string> = {
  chmi: "ČHMÚ",
  pla: "Povodí Labe",
  pvl: "Povodí Vltavy",
  pmo: "Povodí Moravy",
  pod: "Povodí Odry",
  poh: "Povodí Ohře",
};
