import { INITIAL_DATA_ID } from "../data.ts";
import type { Rivers } from "../../shared/rivers.ts";

/** The river data the build embedded in the page, or null (the Vite dev server embeds nothing). */
export function readEmbeddedRivers(doc: Document = document): Rivers | null {
  const text = doc.getElementById(INITIAL_DATA_ID)?.textContent;
  if (!text) return null;
  try {
    return JSON.parse(text) as Rivers;
  } catch {
    return null;
  }
}

/** rivers.json, with the build id so a new deploy is fetched despite the cache. */
export async function loadRivers(fetchImpl: typeof fetch = fetch): Promise<Rivers> {
  const response = await fetchImpl(`/data/rivers.json?v=${__BUILD_ID__}`);
  if (!response.ok) throw new Error(`rivers.json: HTTP ${response.status}`);
  return (await response.json()) as Rivers;
}
