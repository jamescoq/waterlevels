import type { ComponentChildren } from "preact";
import { useRef } from "preact/hooks";

/**
 * The list beside a map. While a card stands in its place it is only hidden, so it comes back
 * with its rows and its scroll position; a page that opens with a card does not carry it at all.
 */
export function KeptList({ hidden, children }: { hidden: boolean; children: ComponentChildren }) {
  const shown = useRef(false);
  if (!hidden) shown.current = true;
  return shown.current ? <div hidden={hidden}>{children}</div> : null;
}
