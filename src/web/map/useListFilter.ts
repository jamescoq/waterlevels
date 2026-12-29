/** What narrows the list beside a map, the same on both pages (map-controls spec). */
import { useCallback, useRef, useState } from "preact/hooks";
import { folded, type Area } from "../../shared/areas.ts";

export function useListFilter<Key extends string>() {
  /** The count pressed above the map; narrows the map too. */
  const [filter, setFilter] = useState<Key | null>(null);
  /** The basin chosen above the map; the map moves there and dims the rest. */
  const [area, setArea] = useState<Area | null>(null);
  const [query, setQuery] = useState("");
  const [onlyInView, setOnly] = useState(false);
  const [inView, setInView] = useState<ReadonlySet<string> | null>(null);
  // The map reports its view on every move; the list needs it only while the checkbox is on.
  const latestInView = useRef<ReadonlySet<string> | null>(null);
  const wantsInView = useRef(false);

  const onInView = useCallback((ids: ReadonlySet<string>) => {
    latestInView.current = ids;
    if (wantsInView.current) setInView(ids);
  }, []);
  const setOnlyInView = (on: boolean) => {
    wantsInView.current = on;
    setOnly(on);
    setInView(on ? latestInView.current : null);
  };
  const words = folded(query);

  return {
    filter,
    setFilter,
    area,
    setArea,
    query,
    setQuery,
    onlyInView,
    setOnlyInView,
    /** The things the map shows; given by the map whenever that set changes. */
    onInView,
    inView,
    /** Whether the search, the basin and the map's view leave a thing in the list. */
    lists: (id: string, itsArea: Area, text: string) =>
      (area === null || itsArea === area) &&
      (inView === null || inView.has(id)) &&
      (words === "" || folded(text).includes(words)),
  };
}
