/** The river page (river-map spec): headline, zoomable map, legend as filter, list and card. */
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { loadRivers } from "./data.ts";
import { GaugeCard } from "./GaugeCard.tsx";
import { gaugeUrl, resolveGauge } from "./location.ts";
import { Mark } from "./Mark.tsx";
import { RiverList } from "./RiverList.tsx";
import { RiverMap, type MapFocus } from "./RiverMap.tsx";
import {
  LEAD,
  LEGEND,
  ONCE_A_DAY,
  buildRiverView,
  gaugeAria,
  matchesFilter,
  type RiverFilter,
  type ViewGauge,
} from "./view.ts";
import { Footer } from "../components/Footer.tsx";
import { Header } from "../components/Header.tsx";
import { pageNow } from "../data.ts";
import { PHONE_QUERY, usePhone } from "../usePhone.ts";
import { gaugeSlug, type Rivers } from "../../shared/rivers.ts";

const czech = new Intl.Collator("cs");
/** By river in Czech order, then the gauge with the larger mean flow first. */
const listOrder = (a: ViewGauge, b: ViewGauge) =>
  czech.compare(a.river, b.river) ||
  (b.meanFlow ?? -1) - (a.meanFlow ?? -1) ||
  czech.compare(a.name, b.name);
/** "Sázava" matches "sazava": no case, no diacritics. */
const folded = (text: string) => gaugeSlug("", text);

export function RiverApp({
  load = loadRivers,
  now = pageNow,
  initial = null,
  initialSelected = null,
}: {
  load?: () => Promise<Rivers>;
  now?: () => Date;
  /** Data embedded in the prerendered page: the first render then matches its HTML. */
  initial?: Rivers | null;
  /** Gauge of the address (?vodocet=), already resolved. */
  initialSelected?: string | null;
}) {
  const [rivers, setRivers] = useState<Rivers | null>(initial);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<string | null>(initialSelected);
  const [focus, setFocus] = useState<MapFocus | null>(
    initialSelected ? { slug: initialSelected, seq: 1, animate: false } : null,
  );
  const [filter, setFilter] = useState<RiverFilter | null>(null);
  const [query, setQuery] = useState("");
  const [onlyInView, setOnlyInView] = useState(false);
  const [inView, setInView] = useState<ReadonlySet<string> | null>(null);
  // The map reports its view on every move; the list needs it only while the checkbox is on.
  const latestInView = useRef<ReadonlySet<string> | null>(null);
  const wantsInView = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const phone = usePhone();

  useEffect(() => {
    if (initial) return;
    load().then(
      (data) => {
        setRivers(data);
        const wanted = resolveGauge(
          data.gauges.map((g) => g.slug),
          location,
          (url) => history.replaceState(null, "", url),
        );
        if (wanted) {
          setSelected(wanted);
          setFocus({ slug: wanted, seq: 1, animate: false });
        }
      },
      () => setError(true),
    );
  }, [load, initial]);

  const view = useMemo(() => (rivers ? buildRiverView(rivers, now()) : null), [rivers, now]);
  const sorted = useMemo(() => (view ? [...view.gauges].sort(listOrder) : []), [view]);
  const listed = useMemo(() => {
    const words = folded(query);
    return sorted.filter(
      (g) =>
        matchesFilter(g, filter) &&
        (!onlyInView || inView === null || inView.has(g.slug)) &&
        (words === "" || folded(`${g.river} ${g.name}`).includes(words)),
    );
  }, [sorted, filter, query, onlyInView, inView]);
  const chosen = selected ? (view?.gauges.find((g) => g.slug === selected) ?? null) : null;

  const onInView = useCallback((slugs: ReadonlySet<string>) => {
    latestInView.current = slugs;
    if (wantsInView.current) setInView(slugs);
  }, []);
  const toggleInView = (on: boolean) => {
    wantsInView.current = on;
    setOnlyInView(on);
    setInView(on ? latestInView.current : null);
  };

  /** On a phone the card is a sheet over the lower half: bring the map above it. */
  const mapAboveSheet = () => {
    if (typeof matchMedia === "function" && matchMedia(PHONE_QUERY).matches) {
      document.querySelector(".rmap")?.scrollIntoView({ block: "start" });
    }
  };
  // A shared link opens with its card: the gauge's mark must not start under the sheet.
  // Only for the card the page opened with; later ones are scrolled by select().
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !chosen) return;
    opened.current = true;
    requestAnimationFrame(mapAboveSheet);
  });

  const select = (slug: string, from: "map" | "list") => {
    opened.current = true;
    setSelected(slug);
    if (from === "list") {
      setFocus((last) => ({ slug, seq: (last?.seq ?? 0) + 1, animate: true }));
    }
    // Replace, not push: the back button leaves the page instead of stepping through gauges.
    history.replaceState(null, "", gaugeUrl(slug, location));
    requestAnimationFrame(() => {
      // The row is gone once the card replaces the list; keep keyboard users in the card.
      if (from === "list") document.getElementById("card-title")?.focus({ preventScroll: true });
      mapAboveSheet();
    });
  };
  const close = useCallback(() => {
    setSelected(null);
    history.replaceState(null, "", gaugeUrl(null, location));
    requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
  }, []);

  useEffect(() => {
    if (selected === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected, close]);

  return (
    <div class={`page reky${chosen && phone ? " with-sheet" : ""}`}>
      <Header page="reky" lastSuccessfulFetch={view?.collectedAt ?? null} />
      {error && <p class="notice">Data se nepodařilo načíst. Zkuste stránku obnovit.</p>}
      {view && (
        <>
          <section class="hero river-hero" aria-labelledby="headline">
            <p class="eyebrow">Kolik vody teče v řekách ČR</p>
            <h1 id="headline" class="headline">
              {view.headline}
            </h1>
            <p>{LEAD}</p>
            <p>{ONCE_A_DAY}</p>
          </section>
          <div class="main">
            <RiverMap
              phone={phone}
              gauges={view.gauges}
              filter={filter}
              selected={selected}
              focus={focus}
              onSelect={(slug) => select(slug, "map")}
              onInView={onInView}
            >
              <ul class="river-legend" aria-label="Legenda: stavy stanic a jejich počty">
                {LEGEND.map((entry) => (
                  <li key={entry.key}>
                    <button
                      type="button"
                      aria-pressed={filter === entry.key}
                      onClick={() => setFilter(filter === entry.key ? null : entry.key)}
                    >
                      <Mark
                        state={entry.key === "flood" ? "usual" : entry.key}
                        flood={entry.key === "flood"}
                      />
                      <span class="text">
                        <span class="title">{entry.label}</span>{" "}
                        <span class="count num">{view.counts[entry.key]}</span>
                        <span class="visually-hidden">, </span>
                        <span class="sub">{entry.hint}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p class="map-credit">
                Data o řekách: Český hydrometeorologický ústav, otevřená data, licence CC BY 4.0,
                neověřená, bez záruky · řeky ©{" "}
                <a href="https://www.openstreetmap.org/copyright">přispěvatelé OpenStreetMap</a> ·
                reliéf: Copernicus WorldDEM-90 © DLR e.V., Airbus · hranice: Natural Earth ·{" "}
                <a href="/metodika/#licence">mapové podklady</a>
              </p>
            </RiverMap>
            <aside
              ref={panel}
              class={`side-panel river-panel${chosen ? " has-card" : ""}`}
              aria-label="Seznam stanic a detail"
              tabIndex={-1}
            >
              {/* Screen readers hear only the river, the gauge and its state. */}
              <p class="visually-hidden" aria-live="polite">
                {chosen ? gaugeAria(chosen) : ""}
              </p>
              {chosen ? (
                <GaugeCard key={chosen.slug} gauge={chosen} onClose={close} />
              ) : (
                <RiverList
                  gauges={listed}
                  query={query}
                  onQuery={setQuery}
                  onlyInView={onlyInView}
                  onOnlyInView={toggleInView}
                  onSelect={(slug) => select(slug, "list")}
                />
              )}
            </aside>
          </div>
        </>
      )}
      <Footer page="reky" />
    </div>
  );
}
