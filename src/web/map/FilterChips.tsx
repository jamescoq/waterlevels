/** The counts above both maps; each narrows the map and the list (map-controls spec). */
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";

export interface FilterChip<Key extends string> {
  key: Key;
  count: number;
  /** In lower case: it follows the number. */
  label: string;
  mark: ComponentChildren;
  title?: string | undefined;
}

export function FilterChips<Key extends string>({
  label,
  chips,
  filter,
  onFilter,
}: {
  label: string;
  chips: FilterChip<Key>[];
  filter: Key | null;
  onFilter: (filter: Key | null) => void;
}) {
  // Plain counts in the prerendered HTML, buttons once a press can do something: without
  // JavaScript nobody meets a button that does not work.
  const [live, setLive] = useState(false);
  useLayoutEffect(() => setLive(true), []);
  return (
    <ul class="chips" aria-label={label}>
      {chips.map((chip) => (
        <li key={chip.key}>
          {live ? (
            <button
              type="button"
              class="chip"
              aria-pressed={filter === chip.key}
              title={chip.title}
              onClick={() => onFilter(filter === chip.key ? null : chip.key)}
            >
              <Count chip={chip} />
            </button>
          ) : (
            <span class="chip" title={chip.title}>
              <Count chip={chip} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

const Count = ({ chip }: { chip: FilterChip<string> }) => (
  <>
    {chip.mark}
    <span>
      <strong>{chip.count}</strong> {chip.label}
    </span>
  </>
);
