/** The list of gauges with its search (river-map spec, "List, search and filter"). */
import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { Mark } from "./Mark.tsx";
import { STATE_LABEL, readingText, type ViewGauge } from "./view.ts";
import { NOTHING_FOUND } from "../map/ListTools.tsx";

/** Rows shown at first, and added by each "Zobrazit další". */
export const FIRST_ROWS = 60;
export const MORE_ROWS = 100;

export interface RiverListProps {
  /** Already sorted and narrowed by everything the visitor chose. */
  gauges: ViewGauge[];
  query: string;
  /** Search and count, above the rows. */
  tools: ComponentChildren;
  onSelect: (slug: string) => void;
}

export function RiverList({ gauges, query, tools, onSelect }: RiverListProps) {
  const [limit, setLimit] = useState(FIRST_ROWS);
  // A new search or filter starts from the top again.
  useEffect(() => setLimit(FIRST_ROWS), [query, gauges.length]);

  return (
    <div class="gauges">
      <h2 class="visually-hidden">Seznam stanic</h2>
      {tools}
      {gauges.length === 0 ? (
        <p class="empty-list">{NOTHING_FOUND}</p>
      ) : (
        <ul class="gauge-list">
          {gauges.map((gauge, i) => (
            // Every row is in the page's HTML; those past the limit wait behind the button.
            <li key={gauge.slug} hidden={i >= limit}>
              <button type="button" class="gauge-row" onClick={() => onSelect(gauge.slug)}>
                <Mark state={gauge.shown} flood={gauge.floodStage !== null} />
                <span class="where">
                  <span class="river">{gauge.river}</span>
                  <span class="name">{gauge.name}</span>
                </span>
                <span class="what">
                  <span class="state">{STATE_LABEL[gauge.shown]}</span>
                  <span class="value num">{readingText(gauge)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {gauges.length > limit && (
        <button type="button" class="more" onClick={() => setLimit(limit + MORE_ROWS)}>
          Zobrazit další
        </button>
      )}
    </div>
  );
}
