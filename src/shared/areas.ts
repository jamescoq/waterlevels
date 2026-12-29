/**
 * What both maps share: the five areas of the basin menu and the frame map positions are in.
 * Without the schemas of rivers.ts, so the reservoir pages do not load them.
 */

/** The areas of the basin menu, in menu order; the same five as the Povodí enterprises. */
export const AREAS = ["vltavy", "labe", "ohre", "moravy", "odry"] as const;
export type Area = (typeof AREAS)[number];

export const AREA_LABEL: Record<Area, string> = {
  vltavy: "Vltavy",
  labe: "Labe",
  ohre: "Ohře",
  moravy: "Moravy",
  odry: "Odry",
};

/**
 * `mapFrame(DESKTOP_MAP_WIDTH)` of the projection, the frame of public/map/geometry.json.
 * Written out, so the browser needs no projection code.
 */
export const MAP_FRAME = { width: 880, height: 505.4 } as const;

/** "Moravská Sázava" → "moravska-sazava": for addresses and for search without diacritics. */
export const folded = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
