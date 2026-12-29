import { useEffect, useMemo, useState } from "preact/hooks";
import { becomeHome, homeUrl, loadLatest, pageNow, resolveLocation, selectionUrl } from "./data.ts";
import { formatDateTime } from "./format.ts";
import { ListTools } from "./map/ListTools.tsx";
import { useCard } from "./map/useCard.ts";
import { useListFilter } from "./map/useListFilter.ts";
import { buildView, matchesStatus, reservoirsText, type StatusFilter } from "./model.ts";
import { usePhone } from "./usePhone.ts";
import { Faq } from "./components/Faq.tsx";
import { Footer } from "./components/Footer.tsx";
import { Header } from "./components/Header.tsx";
import { Hero } from "./components/Hero.tsx";
import { MapPanel, type StationFocus } from "./components/MapPanel.tsx";
import { SidePanel } from "./components/SidePanel.tsx";
import { Skeleton } from "./components/Skeleton.tsx";
import type { Latest } from "../shared/latest.ts";

export function App({
  load = loadLatest,
  now = pageNow,
  initial = null,
  initialSelectedId = null,
}: {
  load?: () => Promise<Latest>;
  now?: () => Date;
  /** Data embedded in a prerendered page: the first render then matches its HTML. */
  initial?: Latest | null;
  /** Station of a station page, already resolved from the address. */
  initialSelectedId?: string | null;
}) {
  const [latest, setLatest] = useState<Latest | null>(initial);
  const [error, setError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focus, setFocus] = useState<StationFocus | null>(null);
  const list = useListFilter<StatusFilter>();

  useEffect(() => {
    if (initial) return;
    load().then(
      (data) => {
        setLatest(data);
        // An unknown id selects nothing and shows no error (station-detail spec).
        const wanted = resolveLocation(
          data.stations.map((s) => s.id),
          location,
          (url) => history.replaceState(null, "", url),
        );
        if (wanted) setSelectedId(wanted);
      },
      () => setError(true),
    );
  }, [load, initial]);

  const view = useMemo(() => (latest ? buildView(latest, now()) : null), [latest, now]);
  const phone = usePhone();

  const selected = selectedId ? (view?.byId.get(selectedId) ?? null) : null;
  const { filter } = list;
  const groups = useMemo(
    () =>
      (view?.groups ?? [])
        .map((group) => ({
          ...group,
          stations: group.stations.filter(
            (s) => matchesStatus(s, filter) && list.lists(s.id, s.basin, `${s.name} ${s.river}`),
          ),
        }))
        .filter((group) => group.stations.length > 0),
    [view, filter, list.query, list.area, list.inView],
  );
  const listed = groups.reduce((n, group) => n + group.stations.length, 0);

  // A row that leaves the list under the pointer sends no mouseleave.
  useEffect(() => setHoveredId(null), [groups]);

  const card = useCard(selected !== null, () => {
    setSelectedId(null);
    history.replaceState(null, "", homeUrl(location));
    becomeHome();
  });
  const select = (id: string, from: "map" | "list") => {
    setSelectedId(id);
    setHoveredId(null);
    if (from === "list") setFocus((last) => ({ id, seq: (last?.seq ?? 0) + 1 }));
    // The address becomes the station's page. Replace, not push: the back button leaves the
    // site instead of stepping through selections.
    history.replaceState(null, "", selectionUrl(id, location));
    card.shown(from);
  };

  return (
    <div class={`page${selected ? " with-sheet" : ""}`}>
      <Header lastSuccessfulFetch={view?.lastSuccessfulFetch ?? null} />
      {error && <p class="notice">Data se nepodařilo načíst. Zkuste stránku obnovit.</p>}
      {!view && !error && <Skeleton />}
      {view?.lastSuccessfulFetch === null && (
        // Before the first collection: no numbers at all (data-transparency spec).
        <p class="notice" role="status">
          Data zatím nejsou k dispozici. Mapa se naplní po prvním stažení dat z webů Povodí.
        </p>
      )}
      {view?.lastSuccessfulFetch && view.stale && (
        <p class="notice stale" role="status">
          Data nejsou aktuální: poslední úspěšné stažení proběhlo{" "}
          {formatDateTime(view.lastSuccessfulFetch)}. Hodnoty mohou být zastaralé.
        </p>
      )}
      {view && (
        <>
          <Hero
            headline={view.headline}
            hasData={view.lastSuccessfulFetch !== null}
            phone={phone}
            cardOpen={selected !== null}
            filter={filter}
            onFilter={list.setFilter}
          />
          <div class="main">
            <MapPanel
              phone={phone}
              stations={view.stations}
              filter={filter}
              area={list.area}
              onArea={list.setArea}
              focus={focus}
              selectedId={selectedId}
              hoveredId={hoveredId}
              onHover={setHoveredId}
              onSelect={(id) => select(id, "map")}
              onInView={list.onInView}
            />
            <SidePanel
              panel={card.panel}
              groups={groups}
              tools={
                <ListTools
                  searchLabel="Hledat nádrž nebo řeku"
                  query={list.query}
                  onQuery={list.setQuery}
                  inViewLabel="Jen nádrže ve výřezu mapy"
                  onlyInView={list.onlyInView}
                  onOnlyInView={list.setOnlyInView}
                  count={reservoirsText(listed)}
                />
              }
              selected={selected}
              hoveredId={hoveredId}
              onHover={setHoveredId}
              onSelect={(id) => select(id, "list")}
              onClose={card.close}
            />
          </div>
          {view.lastSuccessfulFetch !== null && <Faq view={view} />}
        </>
      )}
      <Footer />
    </div>
  );
}
