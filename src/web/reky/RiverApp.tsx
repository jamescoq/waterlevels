/** The river page (river-map spec): headline, counts as filter, zoomable map, list and card. */
import { useEffect, useMemo, useState } from "preact/hooks";
import { loadRivers } from "./data.ts";
import { GaugeCard } from "./GaugeCard.tsx";
import { gaugeUrl, resolveGauge } from "./location.ts";
import { Mark } from "./Mark.tsx";
import { RiverList } from "./RiverList.tsx";
import { RiverMap, type MapFocus } from "./RiverMap.tsx";
import {
  LEAD,
  LEGEND,
  buildRiverView,
  countedStates,
  gaugeAria,
  matchesFilter,
  stationsText,
  type RiverFilter,
  type ViewGauge,
} from "./view.ts";
import { Footer } from "../components/Footer.tsx";
import { Header } from "../components/Header.tsx";
import { pageNow } from "../data.ts";
import { FilterChips } from "../map/FilterChips.tsx";
import { KeptList } from "../map/KeptList.tsx";
import { ListTools } from "../map/ListTools.tsx";
import { useCard } from "../map/useCard.ts";
import { useListFilter } from "../map/useListFilter.ts";
import { usePhone } from "../usePhone.ts";
import type { Rivers } from "../../shared/rivers.ts";

const czech = new Intl.Collator("cs");
/** By river in Czech order, then the gauge with the larger mean flow first. */
const listOrder = (a: ViewGauge, b: ViewGauge) =>
  czech.compare(a.river, b.river) ||
  (b.meanFlow ?? -1) - (a.meanFlow ?? -1) ||
  czech.compare(a.name, b.name);

/** The mark beside a count and in the legend; the flood ring needs a mark to stand around. */
const LegendMark = ({ of }: { of: RiverFilter }) => (
  <Mark state={of === "flood" ? "usual" : of} flood={of === "flood"} />
);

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
  const list = useListFilter<RiverFilter>();
  const { filter } = list;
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
  const listed = useMemo(
    () =>
      sorted.filter(
        (g) => matchesFilter(g, filter) && list.lists(g.slug, g.area, `${g.river} ${g.name}`),
      ),
    [sorted, filter, list.query, list.area, list.inView],
  );
  const chosen = selected ? (view?.gauges.find((g) => g.slug === selected) ?? null) : null;

  const card = useCard(chosen !== null, () => {
    setSelected(null);
    history.replaceState(null, "", gaugeUrl(null, location));
  });
  const select = (slug: string, from: "map" | "list") => {
    setSelected(slug);
    if (from === "list") {
      setFocus((last) => ({ slug, seq: (last?.seq ?? 0) + 1, animate: true }));
    }
    // Replace, not push: the back button leaves the page instead of stepping through gauges.
    history.replaceState(null, "", gaugeUrl(slug, location));
    card.shown(from);
  };

  return (
    <div class={`page reky${chosen ? " with-sheet" : ""}`}>
      <Header page="reky" lastSuccessfulFetch={view?.collectedAt ?? null} />
      {error && <p class="notice">Data se nepodařilo načíst. Zkuste stránku obnovit.</p>}
      {view && (
        <>
          <section class="hero" aria-labelledby="headline">
            <p class="eyebrow">Průtoky na řekách ČR</p>
            <h1 id="headline" class="headline">
              {view.headlineCount === null ? (
                view.headline
              ) : (
                <>
                  Na <span class="accent">{view.headlineCount}</span>
                  {view.headline.slice(`Na ${view.headlineCount}`.length)}
                </>
              )}
            </h1>
            <p>{LEAD}</p>
            <FilterChips
              label="Počty stanic podle stavu"
              chips={countedStates(view.counts).map(({ key, label }) => ({
                key,
                count: view.counts[key],
                label: label.toLowerCase(),
                mark: <LegendMark of={key} />,
              }))}
              filter={filter}
              onFilter={list.setFilter}
            />
          </section>
          <div class="main">
            <RiverMap
              phone={phone}
              gauges={view.gauges}
              filter={filter}
              area={list.area}
              onArea={list.setArea}
              selected={selected}
              focus={focus}
              onSelect={(slug) => select(slug, "map")}
              onInView={list.onInView}
            >
              <ul class="legend" aria-label="Legenda">
                {LEGEND.map((entry) => (
                  <li key={entry.key}>
                    <LegendMark of={entry.key} />
                    <span>
                      <span class="title">{entry.label}</span>
                      <span class="sub">{entry.hint}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p class="map-credit">
                Data o řekách: Český hydrometeorologický ústav, otevřená data, licence CC BY 4.0,
                neověřená, bez záruky; u části stanic státní podniky Povodí, bez záruky · řeky ©{" "}
                <a href="https://www.openstreetmap.org/copyright">přispěvatelé OpenStreetMap</a> ·
                reliéf: Copernicus WorldDEM-90 © DLR e.V., Airbus · hranice: Natural Earth ·{" "}
                <a href="/metodika/#licence">mapové podklady</a>
              </p>
            </RiverMap>
            <aside
              ref={card.panel}
              class={`side-panel${chosen ? " has-card" : ""}`}
              aria-label="Seznam stanic a detail"
              tabIndex={-1}
            >
              {/* Screen readers hear only the river, the gauge and its state. */}
              <p class="visually-hidden" aria-live="polite">
                {chosen ? gaugeAria(chosen) : ""}
              </p>
              {chosen && <GaugeCard key={chosen.slug} gauge={chosen} onClose={card.close} />}
              <KeptList hidden={chosen !== null}>
                <RiverList
                  gauges={listed}
                  query={list.query}
                  tools={
                    <ListTools
                      searchLabel="Hledat řeku nebo stanici"
                      query={list.query}
                      onQuery={list.setQuery}
                      inViewLabel="Jen stanice ve výřezu mapy"
                      onlyInView={list.onlyInView}
                      onOnlyInView={list.setOnlyInView}
                      count={stationsText(listed.length)}
                    />
                  }
                  onSelect={(slug) => select(slug, "list")}
                />
              </KeptList>
            </aside>
          </div>
        </>
      )}
      <Footer page="reky" />
    </div>
  );
}
