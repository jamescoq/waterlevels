import type { ComponentChildren, Ref } from "preact";
import { StationCard } from "./StationCard.tsx";
import { formatPct } from "../format.ts";
import { inPlace } from "../inPlace.ts";
import { KeptList } from "../map/KeptList.tsx";
import { NOTHING_FOUND } from "../map/ListTools.tsx";
import {
  isOutsideRating,
  shownFill,
  statusLabel,
  statusLower,
  statusVars,
  type Group,
  type ViewStation,
} from "../model.ts";
import { stationPath } from "../../shared/pages.ts";

export interface SidePanelProps {
  panel: Ref<HTMLElement>;
  /** The groups of the list, already narrowed by everything the visitor chose. */
  groups: Group[];
  /** Search and count, above the rows. */
  tools: ComponentChildren;
  selected: ViewStation | null;
  hoveredId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  onClose: () => void;
}

/** The list, or the chosen station's card in its place (map-controls spec). */
export function SidePanel({
  panel,
  groups,
  tools,
  selected,
  hoveredId,
  onHover,
  onSelect,
  onClose,
}: SidePanelProps) {
  return (
    <aside
      ref={panel}
      class={`side-panel${selected ? " has-card" : ""}`}
      aria-label="Seznam nádrží a detail"
      tabIndex={-1}
    >
      {/* Screen readers hear only the name and status when the selection changes. */}
      <p class="visually-hidden" aria-live="polite">
        {selected ? `${selected.name}: ${statusLabel(selected.status)}` : ""}
      </p>
      {selected && <StationCard key={selected.id} station={selected} onClose={onClose} />}
      <KeptList hidden={selected !== null}>
        <div class="list">
          {tools}
          {groups.length === 0 ? (
            <p class="empty-list">{NOTHING_FOUND}</p>
          ) : (
            <StationList
              groups={groups}
              hoveredId={hoveredId}
              onHover={onHover}
              onSelect={onSelect}
            />
          )}
        </div>
      </KeptList>
    </aside>
  );
}

function StationList({
  groups,
  hoveredId,
  onHover,
  onSelect,
}: Pick<SidePanelProps, "groups" | "hoveredId" | "onHover" | "onSelect">) {
  return (
    <div class="list-scroll">
      {groups.map((group) => (
        <section key={group.basin} class="group" aria-labelledby={`group-${group.basin}`}>
          <h2 id={`group-${group.basin}`}>
            <span>{group.title}</span>
            <span class="num">{group.stations.length}</span>
          </h2>
          {group.stations.map((s) => {
            const fill = shownFill(s);
            const outside = isOutsideRating(s.status);
            return (
              // A real link: search engines and visitors without JavaScript reach the
              // station's page through it, and it can be opened in a new tab.
              <a
                key={s.id}
                href={stationPath(s.id)}
                class={`row${s.id === hoveredId ? " hovered" : ""}`}
                style={statusVars(s.status)}
                onMouseEnter={() => onHover(s.id)}
                onMouseLeave={() => onHover(null)}
                onFocus={() => onHover(s.id)}
                onBlur={() => onHover(null)}
                onClick={inPlace(() => onSelect(s.id))}
              >
                <span class="dot" aria-hidden="true" />
                <span style={{ minWidth: 0 }}>
                  <span class="name">{s.name}</span>
                  <span class="meta">
                    {outside ? `${s.river} · ${statusLower(s.status)}` : s.river}
                  </span>
                </span>
                <span class="bar" aria-hidden="true">
                  <span
                    style={{ width: `${fill === null ? 0 : Math.min(100, Math.max(0, fill))}%` }}
                  />
                </span>
                {/* The visible text is the accessible name (WCAG 2.5.3); colour alone shows
                      the status of a rated station, so screen readers get it in words. */}
                <span class="pct" aria-hidden={fill === null ? "true" : undefined}>
                  {formatPct(fill)}
                </span>
                {outside ? null : <span class="visually-hidden">, {statusLower(s.status)}</span>}
              </a>
            );
          })}
        </section>
      ))}
    </div>
  );
}
