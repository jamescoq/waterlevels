import type { ShownState } from "./view.ts";

/**
 * A gauge's mark: a circle of one size, filled like a glass by its state, with a ring at a flood
 * stage (river-map spec, "Marks by state"). Drawn by CSS; carries no text.
 */
export function Mark({ state, flood = false }: { state: ShownState; flood?: boolean }) {
  return <span class={`mark ${state}${flood ? " flood" : ""}`} aria-hidden="true" />;
}
