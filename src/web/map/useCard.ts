/**
 * The card that opens in place of the list, the same on both pages (map-controls spec, "Card in
 * place of the list"): Escape closes it, keyboard focus follows it, and on a phone, where it is
 * a sheet over the lower half of the screen, the map is brought above it.
 */
import { useEffect, useRef } from "preact/hooks";
import { PHONE_QUERY } from "../usePhone.ts";

const onPhone = () => typeof matchMedia === "function" && matchMedia(PHONE_QUERY).matches;

/** The map moves to a station chosen in the list for less than this (useMapZoom.ts), ms. */
const MAP_MOVES = 500;

const mapAboveSheet = () => {
  if (!onPhone()) return;
  document.querySelector(".zoom-map")?.scrollIntoView({ block: "start" });
  // On a phone held sideways the map is taller than what the sheet leaves of the screen.
  const markAboveSheet = () => {
    const mark = document.querySelector('.zoom-map [aria-pressed="true"]')?.getBoundingClientRect();
    const sheet = document.querySelector(".side-panel.has-card")?.getBoundingClientRect();
    if (mark && sheet && (mark.top < 0 || mark.bottom > sheet.top)) {
      scrollBy(0, (mark.top + mark.bottom) / 2 - sheet.top / 2);
    }
  };
  markAboveSheet();
  setTimeout(markAboveSheet, MAP_MOVES);
};

export function useCard(open: boolean, close: () => void) {
  const panel = useRef<HTMLElement>(null);

  // A link to a card: its mark must not start under the sheet. Only for the card the page opened
  // with; later ones are scrolled when they are chosen.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !open) return;
    opened.current = true;
    requestAnimationFrame(mapAboveSheet);
  });

  // Where the page stood when a row of the list was pressed: closing the card returns there.
  const cameFrom = useRef<number | null>(null);
  const closed = () => {
    close();
    const back = cameFrom.current;
    cameFrom.current = null;
    requestAnimationFrame(() => {
      panel.current?.focus({ preventScroll: true });
      if (back !== null) scrollTo(0, back);
    });
  };
  const latest = useRef(closed);
  latest.current = closed;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return {
    /** Goes on the panel that holds the list and the card. */
    panel,
    close: closed,
    /** Call after a card was opened from the map or the list. */
    shown: (from: "map" | "list") => {
      opened.current = true;
      cameFrom.current = from === "list" ? scrollY : null;
      requestAnimationFrame(() => {
        // The row is gone once the card replaces the list; keep keyboard users in the card.
        if (from === "list") {
          document.getElementById("card-title")?.focus({ preventScroll: true });
          // The card starts where the list did, which may be above the screen by now.
          if (!onPhone() && (panel.current?.getBoundingClientRect().top ?? 0) < 0) {
            panel.current?.scrollIntoView({ block: "start" });
          }
        }
        mapAboveSheet();
      });
    },
  };
}
