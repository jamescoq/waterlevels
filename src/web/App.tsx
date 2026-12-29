import { useEffect, useMemo, useState } from "preact/hooks";
import { loadLatest, pageNow, resolveLocation, selectionUrl } from "./data.ts";
import { formatDateTime } from "./format.ts";
import { buildView } from "./model.ts";
import { usePhone } from "./usePhone.ts";
import { Faq } from "./components/Faq.tsx";
import { Footer } from "./components/Footer.tsx";
import { Header } from "./components/Header.tsx";
import { Hero } from "./components/Hero.tsx";
import { MapPanel } from "./components/MapPanel.tsx";
import { SidePanel, type Tab } from "./components/SidePanel.tsx";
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
  const [tab, setTab] = useState<Tab>(initialSelectedId ? "detail" : "list");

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
        if (wanted) {
          setSelectedId(wanted);
          setTab("detail");
        }
      },
      () => setError(true),
    );
  }, [load, initial]);

  const view = useMemo(() => (latest ? buildView(latest, now()) : null), [latest, now]);
  const phone = usePhone();

  const select = (id: string, from: "map" | "list" = "map") => {
    setSelectedId(id);
    setHoveredId(null);
    setTab("detail");
    // A list row disappears when the card replaces the list; keep keyboard users in the card.
    if (from === "list")
      requestAnimationFrame(() => document.getElementById("card-title")?.focus());
    // The address becomes the station's page. Replace, not push: the back button leaves the
    // site instead of stepping through selections.
    history.replaceState(null, "", selectionUrl(id, location));
  };

  return (
    <div class="page">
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
            cardOpen={tab === "detail" && selectedId !== null && view.byId.has(selectedId)}
          />
          <div class="main">
            <MapPanel
              phone={phone}
              frame={latest!.map.desktop}
              stations={view.stations}
              selectedId={selectedId}
              hoveredId={hoveredId}
              onHover={setHoveredId}
              onSelect={select}
            />
            <SidePanel
              phone={phone}
              view={view}
              tab={tab}
              onTab={setTab}
              selected={selectedId ? (view.byId.get(selectedId) ?? null) : null}
              hoveredId={hoveredId}
              onHover={setHoveredId}
              onSelect={(id) => select(id, "list")}
            />
          </div>
          {view.lastSuccessfulFetch !== null && <Faq view={view} />}
        </>
      )}
      <Footer />
    </div>
  );
}
