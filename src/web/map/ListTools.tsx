/** Search, "Jen … ve výřezu mapy" and the count above both lists (map-controls spec). */
export function ListTools({
  searchLabel,
  query,
  onQuery,
  inViewLabel,
  onlyInView,
  onOnlyInView,
  count,
}: {
  searchLabel: string;
  query: string;
  onQuery: (query: string) => void;
  inViewLabel: string;
  onlyInView: boolean;
  onOnlyInView: (on: boolean) => void;
  /** "117 nádrží" */
  count: string;
}) {
  return (
    <>
      <input
        type="search"
        class="list-search"
        aria-label={searchLabel}
        placeholder={searchLabel}
        value={query}
        onInput={(event) => onQuery(event.currentTarget.value)}
      />
      <div class="list-tools">
        <label class="in-view">
          <input
            type="checkbox"
            checked={onlyInView}
            onChange={(event) => onOnlyInView(event.currentTarget.checked)}
          />
          {inViewLabel}
        </label>
        <p class="list-count" role="status">
          {count}
        </p>
      </div>
    </>
  );
}

export const NOTHING_FOUND = "Nic neodpovídá. Zkuste jiný název nebo zrušte filtr.";
