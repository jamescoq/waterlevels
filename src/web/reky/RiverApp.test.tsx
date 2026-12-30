// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RiverApp } from "./RiverApp.tsx";
import { buildRiverView, stationsText } from "./view.ts";
import { gaugeSlug, type Rivers } from "../../shared/rivers.ts";
import { RIVERS_NOW as now, fixtureRivers } from "../../../test/fixture-rivers.ts";

const root = join(import.meta.dirname, "../../..");
const geometry = readFileSync(join(root, "public/map/geometry.json"), "utf8");
const basins = readFileSync(join(root, "public/map/basins.json"), "utf8");
const rivers = fixtureRivers();
const view = buildRiverView(rivers, now);
const plain = (text: string | null | undefined) => (text ?? "").replace(/\u00a0/g, " ");

/** The data with one gauge changed. */
const withGauge = (slug: string, change: (g: Rivers["gauges"][number]) => void): Rivers => {
  const copy = structuredClone(rivers);
  change(copy.gauges.find((g) => g.slug === slug)!);
  return copy;
};

let mapWidth = 1000;
let requested: string[] = [];
let phoneLayout = false;
let layoutListeners: (() => void)[] = [];
/** The screen changes: the layout's media query and the window's size, in either order. */
const resizeTo = (width: number, phone: boolean, first: "layout" | "size") => {
  const layout = () => {
    phoneLayout = phone;
    act(() => layoutListeners.forEach((listener) => listener()));
  };
  const size = () => {
    mapWidth = width;
    fireEvent(window, new Event("resize"));
  };
  for (const step of first === "layout" ? [layout, size] : [size, layout]) step();
};
const zoomOf = (container: Element) =>
  Number(container.querySelector<HTMLElement>(".zoom-map")!.dataset.zoom);
const placeOf = (mark: HTMLElement) => [parseFloat(mark.style.left), parseFloat(mark.style.top)];

beforeEach(() => {
  history.replaceState(null, "", "/reky/");
  mapWidth = 1000;
  requested = [];
  vi.stubGlobal("fetch", async (url: string) => {
    requested.push(url);
    if (url.includes("basins")) return new Response(basins);
    return new Response(url.includes("rivers-detail") ? "{}" : geometry);
  });
  // No animation, so the map jumps and the tests need no timers; the phone layout on demand.
  phoneLayout = false;
  layoutListeners = [];
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return (
        query.includes("prefers-reduced-motion") || (query.includes("max-width") && phoneLayout)
      );
    },
    addEventListener(_type: string, listener: () => void) {
      if (query.includes("max-width")) layoutListeners.push(listener);
    },
    removeEventListener() {},
  }));
  // happy-dom lays nothing out; the map reads its width from here.
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains("zoom-map") ? mapWidth : 0;
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (data: Rivers = rivers, selected: string | null = null) =>
  render(<RiverApp initial={data} initialSelected={selected} now={() => now} />);
const rows = (container: Element) => [...container.querySelectorAll<HTMLElement>(".gauge-list li")];
const visibleRows = (container: Element) => rows(container).filter((li) => !li.hidden);
const search = (text: string) =>
  fireEvent.input(screen.getByRole("searchbox", { name: "Hledat řeku nebo stanici" }), {
    target: { value: text },
  });
const openFromList = (container: Element, slug: string) => {
  const gauge = rivers.gauges.find((g) => g.slug === slug)!;
  search(gauge.name);
  const row = rows(container).find((li) => plain(li.textContent).includes(gauge.name))!;
  fireEvent.click(within(row).getByRole("button"));
};
const countLine = (container: Element) => plain(container.querySelector(".map-count")?.textContent);

describe("way back to the list (map-controls spec)", () => {
  it("keeps the rows added by Zobrazit další", () => {
    const { container } = show();
    fireEvent.click(screen.getByRole("button", { name: "Zobrazit další" }));
    expect(visibleRows(container)).toHaveLength(160);
    fireEvent.click(visibleRows(container)[100]!.querySelector("button")!);
    fireEvent.click(screen.getByRole("button", { name: "← Zpět na seznam" }));
    expect(visibleRows(container)).toHaveLength(160);
  });
});

describe("river page (river-map spec, Headline and notes; data-transparency spec)", () => {
  it("offers the switch back to the reservoirs and marks the rivers as current", () => {
    show();
    const nav = within(screen.getByRole("banner")).getByRole("navigation", { name: "Mapy" });
    const links = within(nav).getAllByRole("link");
    expect(
      links.map((a) => [a.querySelector(".label")!.textContent, a.getAttribute("href")]),
    ).toEqual([
      ["Nádrže", "/"],
      ["Řeky", "/reky/"],
    ]);
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual([null, "page"]);
  });

  it("shows the wordmark, the collection time, the headline and the note", () => {
    show();
    expect(screen.getByRole("banner").textContent).toContain("Stav řek");
    expect(plain(screen.getByRole("banner").textContent)).toContain(
      "Aktualizováno 29. 12. 2026, 11:33",
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(view.headline);
    expect(view.headline).toMatch(/^Na \d+ z \d+ stanic je vysoký průtok$/);
    expect(document.querySelector("#headline .accent")!.textContent).toBe(
      `${view.counts.high} z ${view.counts.low + view.counts.usual + view.counts.high}`,
    );
    screen.getByText(
      "Průtok porovnáváme s tím, co je na stanici během roku běžné. Neříká, jestli je řeka sjízdná. " +
        "Stav se načítá jednou denně, aktuální hodnotu najdete u ČHMÚ nebo Povodí.",
    );
  });

  it("counts each state above the map and explains it in the legend under it", () => {
    show();
    const counts = screen.getByRole("list", { name: "Počty stanic podle stavu" });
    expect(
      within(counts)
        .getAllByRole("listitem")
        .map((li) => plain(li.textContent)),
    ).toEqual([
      `${view.counts.high} vysoký průtok`,
      `${view.counts.usual} běžný průtok`,
      `${view.counts.low} nízký průtok`,
      `${view.counts["no-comparison"]} bez srovnání`,
      // Orlice – Hradec Králové, out of order when the data were saved.
      "1 bez aktuálních dat",
    ]);
    const legend = screen.getByRole("list", { name: "Legenda" });
    expect(
      within(legend)
        .getAllByRole("listitem")
        .map((li) => plain(li.textContent)),
    ).toEqual([
      "Vysoký průtokjako v nejvodnější čtvrtině roku",
      "Běžný průtokprostřední polovina roku",
      "Nízký průtokjako v nejsušší čtvrtině roku",
      "Bez srovnáníchybí průtok nebo běžné hodnoty",
      "Bez aktuálních datměření je starší než 36 hodin",
      "Povodňový stupeňpodle ČHMÚ nebo Povodí",
    ]);
    expect(within(legend).queryByRole("button")).toBeNull();
  });

  it("counts flood stages and old data above the map only when there are some", () => {
    const flooded = withGauge("sazava-kacov", (g) => {
      g.floodStage = 1;
    });
    show({ ...flooded, gauges: flooded.gauges.filter((g) => g.reading !== null) });
    expect(
      plain(screen.getByRole("list", { name: "Počty stanic podle stavu" }).textContent),
    ).toMatch(/bez srovnání1 povodňový stupeň$/);
    cleanup();
    show(
      withGauge("sazava-kacov", (g) => {
        g.reading = null;
      }),
    );
    expect(
      plain(screen.getByRole("list", { name: "Počty stanic podle stavu" }).textContent),
    ).toMatch(/bez srovnání2 bez aktuálních dat$/);
  });

  it("credits ČHMÚ with the licence and the map's sources", () => {
    const { container } = show();
    const credit = plain(container.querySelector(".map-credit")?.textContent);
    expect(credit).toContain(
      "Data o řekách: Český hydrometeorologický ústav, otevřená data, licence CC BY 4.0, neověřená, bez záruky",
    );
    expect(credit).toContain("OpenStreetMap");
    expect(credit).toContain("Copernicus");
    expect(credit).toContain("Natural Earth");
  });

  it("does not present itself as a service of ČHMÚ or a Povodí", () => {
    show();
    expect(plain(screen.getByRole("contentinfo").textContent)).toContain(
      "Neoficiální projekt, nejde o službu ČHMÚ, státních podniků Povodí ani státu.",
    );
  });

  it("says so before the first collection", () => {
    show({
      ...rivers,
      collectedAt: null,
      gauges: rivers.gauges.map((g) => ({
        ...g,
        reading: null,
        state: "no-comparison" as const,
        floodStage: null,
      })),
    });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Aktuální data o řekách nejsou k dispozici",
    );
    expect(screen.getByRole("banner").textContent).not.toContain("Aktualizováno");
  });
});

describe("list, search and filter (river-map spec)", () => {
  it("lists every gauge, 60 rows at first and 100 more on request", () => {
    const { container } = show();
    expect(rows(container)).toHaveLength(rivers.gauges.length);
    expect(visibleRows(container)).toHaveLength(60);
    fireEvent.click(screen.getByRole("button", { name: "Zobrazit další" }));
    expect(visibleRows(container)).toHaveLength(160);
  });

  it("sorts by river in Czech order, then by mean flow", () => {
    const { container } = show();
    const names = rows(container).map((li) => li.querySelector(".river")!.textContent!);
    const sorted = [...names].sort(new Intl.Collator("cs").compare);
    expect(names).toEqual(sorted);
    const first = (river: string) =>
      plain(
        rows(container).find((li) => li.querySelector(".river")!.textContent === river)!
          .textContent,
      );
    // Děčín carries more water than Špindlerův Mlýn.
    expect(first("Labe")).toMatch(/Litoměřice|Děčín|Ústí/);
  });

  it("shows each row's state and its flow, or the level without a flow", () => {
    const { container } = show();
    search("Kácov");
    expect(plain(visibleRows(container)[0]!.textContent)).toMatch(
      /^SázavaKácovBěžný průtok5,20 m³\/s$/,
    );
    // ČHMÚ gives a level only, and no Povodí has a flow for it.
    search("Litoměřice");
    expect(plain(visibleRows(container)[0]!.textContent)).toMatch(
      /^LabeLitoměřiceBez srovnání\d+(,\d)? cm$/,
    );
  });

  it("finds rivers and gauges without diacritics and counts them", () => {
    const { container } = show();
    search("sazava");
    const rivers_ = new Set(
      visibleRows(container).map((li) => li.querySelector(".river")!.textContent),
    );
    expect(rivers_).toEqual(new Set(["Sázava", "Moravská Sázava"]));
    const expected = rivers.gauges.filter((g) =>
      gaugeSlug("", `${g.river} ${g.name}`).includes("sazava"),
    );
    expect(rows(container)).toHaveLength(expected.length);
    expect(container.querySelector(".list-count")!.textContent).toBe(stationsText(expected.length));
    search("KÁCOV");
    expect(plain(container.querySelector(".list-count")!.textContent)).toBe("1 stanice");
  });

  it("says when nothing matches", () => {
    const { container } = show();
    search("xyzxyz");
    expect(rows(container)).toHaveLength(0);
    screen.getByText("Nic neodpovídá. Zkuste jiný název nebo zrušte filtr.");
    expect(screen.queryByRole("button", { name: "Zobrazit další" })).toBeNull();
  });

  it("filters map and list by a count above the map, and clears on a second activation", () => {
    const { container } = show();
    const high = screen.getByRole("button", { name: /vysoký průtok$/ });
    expect(high.getAttribute("aria-pressed")).toBe("false");
    expect(countLine(container)).toMatch(
      /^Zobrazeno \d+ z 660 stanic ve výřezu, přibližte pro další$/,
    );

    fireEvent.click(high);
    expect(high.getAttribute("aria-pressed")).toBe("true");
    expect(rows(container)).toHaveLength(view.counts.high);
    expect(rows(container).every((li) => li.textContent!.includes("Vysoký průtok"))).toBe(true);
    expect(countLine(container)).toMatch(
      new RegExp(`^Zobrazeno \\d+ z ${view.counts.high} stanic ve výřezu`),
    );
    for (const mark of container.querySelectorAll(".gauge-mark")) {
      expect(mark.getAttribute("aria-label")).toContain("Vysoký průtok");
    }

    fireEvent.click(high);
    expect(high.getAttribute("aria-pressed")).toBe("false");
    expect(rows(container)).toHaveLength(rivers.gauges.length);
  });

  it("says when no gauge of the filter is in view", () => {
    const { container } = show(
      withGauge("sazava-kacov", (g) => {
        g.floodStage = 1;
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^1 povodňový stupeň$/ }));
    expect(rows(container)).toHaveLength(1);
    fireEvent.change(screen.getByRole("combobox", { name: "Povodí" }), {
      target: { value: "odry" },
    });
    expect(countLine(container)).toBe("Ve výřezu žádná taková stanice není");
    screen.getByText("Nic neodpovídá. Zkuste jiný název nebo zrušte filtr.");
  });

  it("narrows the list to the chosen basin and to the map's view", () => {
    const { container } = show();
    fireEvent.change(screen.getByRole("combobox", { name: "Povodí" }), {
      target: { value: "odry" },
    });
    // The chosen basin alone, although the map around it shows gauges of others.
    const odry = rivers.gauges.filter((g) => g.area === "odry").length;
    expect(rows(container)).toHaveLength(odry);
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "Přiblížit" }));
    expect(rows(container)).toHaveLength(odry);
    fireEvent.click(screen.getByRole("checkbox", { name: "Jen stanice ve výřezu mapy" }));
    expect(rows(container).length).toBeLessThan(odry);
    expect(rows(container).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("checkbox", { name: "Jen stanice ve výřezu mapy" }));
    expect(rows(container).some((li) => li.textContent!.includes("Opava"))).toBe(true);
    expect(rows(container).some((li) => li.textContent!.includes("Berounka"))).toBe(false);
  });
});

describe("gauge card (river-map and river-status specs)", () => {
  it("opens from the list with everything the card promises", () => {
    const { container } = show();
    openFromList(container, "sazava-kacov");
    const card = within(screen.getByRole("article"));
    expect(card.getByRole("heading", { level: 2 }).textContent).toBe("Sázava");
    card.getByText("Kácov · povodí Vltavy");
    card.getByText("Běžný průtok");
    card.getByText(/^Aspoň tolik vody tu teče asi \d+ dní v roce\.$/);
    const text = plain(screen.getByRole("article").textContent);
    expect(text).toContain("Průtok5,20 m³/s");
    expect(text).toMatch(/Výška hladiny\d+ cm/);
    expect(text).toMatch(
      /Změna za 3 hodiny před měřenímprůtok (↗|↘|beze změny).*hladina (↗|↘|beze změny)/,
    );
    expect(text).toMatch(/Měřeno29\. 12\. 2026, \d+:\d\d/);
    expect(text).toContain("Zdroj: ČHMÚ, data bez záruky, neověřená");
    expect(text).toContain("Neříká, jestli je řeka sjízdná.");
    const link = card.getByRole("link", { name: "Aktuální stav na webu ČHMÚ" });
    expect(link.getAttribute("href")).toMatch(/^https:\/\/hydro\.chmi\.cz\/hpps\//);
    // The scale names both thresholds.
    const kacov = rivers.gauges.find((g) => g.slug === "sazava-kacov")!;
    const scale = plain(card.getByRole("img").getAttribute("aria-label"));
    expect(scale).toContain("Průtok 5,20 m³/s");
    for (const days of [270, 90]) {
      const flow = kacov.curve!.find(([d]) => d === days)![1];
      expect(scale).toContain(String(flow).replace(".", ","));
    }
    // The list is replaced by the card, and the mark is on the map.
    expect(container.querySelector(".gauge-list")!.closest("[hidden]")).not.toBeNull();
    expect(
      container.querySelector('.gauge-mark[aria-pressed="true"]')!.getAttribute("aria-label"),
    ).toBe("Sázava – Kácov: Běžný průtok");
  });

  it("tells screen readers only the river, the gauge and the state", () => {
    const { container } = show();
    const live = container.querySelector('[aria-live="polite"]')!;
    expect(live.textContent).toBe("");
    openFromList(container, "sazava-kacov");
    expect(live.textContent).toBe("Sázava – Kácov: Běžný průtok");
  });

  it("says why a gauge has no comparison", () => {
    const { container } = show();
    openFromList(container, "labe-litomerice");
    screen.getByText("Stanice měří jen výšku hladiny, průtok ne.");
    expect(plain(screen.getByRole("article").textContent)).toContain("Průtok–");
    expect(screen.queryByRole("img")).toBeNull();
    cleanup();

    const without = (source: (code: string) => boolean) =>
      rivers.gauges.find(
        (g) => source(g.source) && !g.curve && !g.estimate && g.reading?.flow != null,
      )!;
    show(rivers, without((code) => code === "chmi").slug);
    screen.getByText("ČHMÚ pro tuto stanici nezveřejňuje běžné průtoky.");
    cleanup();

    show(rivers, without((code) => code === "pvl").slug);
    screen.getByText("Povodí Vltavy pro tuto stanici nezveřejňuje běžné průtoky.");
  });

  it("names the Povodí that measures the gauge and says the comparison is an estimate", () => {
    const { container } = show();
    openFromList(container, "otava-topelec");
    const card = within(screen.getByRole("article"));
    card.getByText("Topělec · povodí Vltavy");
    card.getByText("Srovnání je odhad z průměrného průtoku a hranice sucha.");
    const text = plain(screen.getByRole("article").textContent);
    // Qa 23,5 and Q355 5,49 m³/s.
    expect(text).toContain("Podle čísel Povodí Vltavy je tu běžný průtok asi 10,3 až 26,4 m³/s.");
    expect(text).toContain("Zdroj: Povodí Vltavy, data bez záruky, neověřená");
    expect(text).toContain("Neříká, jestli je řeka sjízdná.");
    expect(text).not.toContain("ČHMÚ");
    // Neither the days of the year nor the change can be told from what the Povodí gives.
    expect(text).not.toContain("dní v roce");
    expect(text).not.toContain("Změna za 3 hodiny");
    expect(
      card.getByRole("link", { name: "Aktuální stav na webu Povodí Vltavy" }).getAttribute("href"),
    ).toBe("https://www.pvl.cz/portal/SaP/cz/pc/Mereni.aspx?id=OTTO&oid=1");
  });

  it("names both sources and both times when the flow is filled in", () => {
    const { container } = show();
    openFromList(container, "labe-nymburk");
    const card = within(screen.getByRole("article"));
    const text = plain(screen.getByRole("article").textContent);
    expect(text).toContain("Průtok85,2 m³/s");
    expect(text).toContain("Zdroj: průtok Povodí Labe, hladina ČHMÚ, data bez záruky, neověřená");
    expect(text).toMatch(/Změna za 3 hodiny před měřenímhladina (↗|↘|beze změny)/);
    expect(text).toMatch(/Měřenoprůtok 29\. 12\. 2026, 11:05hladina 29\. 12\. 2026, 11:10/);
    card.getByText(/^Aspoň tolik vody tu teče/);
    card.getByRole("link", { name: "Aktuální stav na webu Povodí Labe" });
    card.getByRole("link", { name: "Aktuální stav na webu ČHMÚ" });
  });

  it("names only the Povodí when the whole reading is theirs", () => {
    const whole = withGauge("labe-nymburk", (g) => {
      g.reading!.measuredAt = g.flowFrom!.measuredAt;
      g.reading!.levelChange3h = null;
      g.flowFrom!.level = true;
    });
    show(whole, "labe-nymburk");
    const text = plain(screen.getByRole("article").textContent);
    expect(text).toContain("Zdroj: Povodí Labe, data bez záruky, neověřená");
    expect(text).toMatch(/Měřeno29\. 12\. 2026, 11:05/);
    expect(text).not.toContain("Změna za 3 hodiny");
  });

  it("credits ČHMÚ's level also when both sources measured at the same time", () => {
    const sameTime = withGauge("labe-nymburk", (g) => {
      g.reading!.measuredAt = g.flowFrom!.measuredAt;
    });
    show(sameTime, "labe-nymburk");
    const text = plain(screen.getByRole("article").textContent);
    expect(text).toContain("Zdroj: průtok Povodí Labe, hladina ČHMÚ,");
    expect(text).toContain("Změna za 3 hodiny");
    // One time is enough for both.
    expect(text).toMatch(/Měřeno29\. 12\. 2026, 11:05/);
  });

  it("shows both gauges in Hradec Králové: a level alone, and one out of order", () => {
    show(rivers, "labe-hradec-kralove");
    expect(plain(screen.getByRole("article").textContent)).toContain("88 cm");
    screen.getByText("Povodí Labe teď pro tuto stanici průtok neuvádí.");
    cleanup();
    show(rivers, "orlice-hradec-kralove");
    within(screen.getByRole("article")).getByText("Bez aktuálních dat");
  });

  it("does not say that a Povodí gauge measures no flow when today's is missing", () => {
    show(
      withGauge("otava-topelec", (g) => {
        g.reading!.flow = null;
        g.reading!.level = 80;
        g.state = "no-comparison";
      }),
      "otava-topelec",
    );
    screen.getByText("Povodí Vltavy teď pro tuto stanici průtok neuvádí.");
    expect(screen.queryByText(/měří jen výšku hladiny/)).toBeNull();
  });

  it("treats a filled-in flow as old by the older of its two times", () => {
    const old = withGauge("labe-nymburk", (g) => {
      g.flowFrom!.measuredAt = new Date(now.getTime() - 37 * 3600_000).toISOString();
    });
    show(old, "labe-nymburk");
    within(screen.getByRole("article")).getByText("Bez aktuálních dat");
  });

  it("says whose flood stage it is", () => {
    show(
      withGauge("otava-topelec", (g) => {
        g.floodStage = 1;
      }),
      "otava-topelec",
    );
    screen.getByText("1. povodňový stupeň podle Povodí Vltavy v čase měření");
  });

  it("credits ČHMÚ with its licence and the Povodí without one", () => {
    const { container } = show();
    const credit = plain(container.querySelector(".map-credit")!.textContent);
    expect(credit).toMatch(/Český hydrometeorologický ústav, otevřená data, licence CC BY 4\.0/);
    expect(credit).toMatch(/u části stanic státní podniky Povodí, bez záruky/);
    expect(plain(container.querySelector(".site-footer")!.textContent)).toContain(
      "u části stanic státní podniky Povodí",
    );
  });

  it("keeps the last value of a gauge without current data and says how old it is", () => {
    const old = withGauge("sazava-kacov", (g) => {
      g.reading!.measuredAt = new Date(now.getTime() - 37 * 3600_000).toISOString();
      g.floodStage = 2;
    });
    show(old, "sazava-kacov");
    const card = within(screen.getByRole("article"));
    card.getByText("Bez aktuálních dat");
    card.getByText("Poslední měření je starší než 36 hodin.");
    const text = plain(screen.getByRole("article").textContent);
    expect(text).toContain("Průtok5,20 m³/s");
    expect(text).toContain("Měřeno27. 12. 2026");
    expect(text).not.toContain("povodňový stupeň");
    expect(text).not.toContain("Aspoň tolik vody");
  });

  it("does not claim an old measurement for a gauge that has none", () => {
    const { container } = show(
      withGauge("sazava-kacov", (g) => {
        g.reading = null;
        g.state = "no-comparison";
        g.floodStage = null;
      }),
    );
    openFromList(container, "sazava-kacov");
    const card = within(screen.getByRole("article"));
    card.getByText("Stanice zatím nemá žádné měření.");
    expect(card.queryByText("Poslední měření je starší než 36 hodin.")).toBeNull();
    expect(screen.getByRole("article").textContent).toContain("Bez aktuálních dat");
  });

  it("names a flood stage in ČHMÚ's words and an affected measurement", () => {
    const flood = withGauge("sazava-kacov", (g) => {
      g.floodStage = 2;
      g.reading!.affected = true;
    });
    const { container } = show(flood, "sazava-kacov");
    screen.getByText("2. povodňový stupeň podle ČHMÚ v čase měření");
    screen.getByText("Měření může být ovlivněné (led, práce v korytě)");
    const mark = container.querySelector('.gauge-mark[aria-pressed="true"]')!;
    expect(mark.getAttribute("aria-label")).toBe(
      "Sázava – Kácov: Běžný průtok, 2. povodňový stupeň",
    );
    expect(mark.classList.contains("flood")).toBe(true);
  });

  it("words an unknown change", () => {
    const unknown = withGauge("sazava-kacov", (g) => {
      g.reading!.flowChange3h = null;
      g.reading!.levelChange3h = null;
    });
    show(unknown, "sazava-kacov");
    expect(plain(screen.getByRole("article").textContent)).toContain(
      "Změna za 3 hodiny před měřenímneznámá",
    );
  });

  it("closes with the back button and with Escape", () => {
    const { container } = show();
    openFromList(container, "sazava-kacov");
    fireEvent.click(screen.getByRole("button", { name: "← Zpět na seznam" }));
    expect(screen.queryByRole("article")).toBeNull();
    expect(container.querySelector(".gauge-list")!.closest("[hidden]")).toBeNull();
    expect(location.search).toBe("");

    openFromList(container, "sazava-kacov");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("article")).toBeNull();
    expect(container.querySelector('.gauge-mark[aria-pressed="true"]')).toBeNull();
  });

  it("opens from a mark on the map", () => {
    const { container } = show();
    const mark = container.querySelector<HTMLElement>(".gauge-mark")!;
    fireEvent.click(mark);
    expect(mark.getAttribute("aria-pressed")).toBe("true");
    expect(mark.getAttribute("aria-label")).toContain(
      screen.getByRole("heading", { level: 2 }).textContent!,
    );
  });
});

describe("link to a gauge (river-map spec)", () => {
  it("opens with the gauge of the address selected", () => {
    const { container } = show(rivers, "sazava-kacov");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Sázava");
    expect(container.querySelector('.gauge-mark[aria-pressed="true"]')).not.toBeNull();
  });

  it("follows the selection in the address without adding history entries", () => {
    const { container } = show();
    const before = history.length;
    for (const slug of [
      "sazava-kacov",
      "vltava-vyssi-brod",
      "labe-decin",
      "otava-pisek",
      "morava-straznice",
    ]) {
      openFromList(container, slug);
      expect(location.pathname + location.search).toBe(`/reky/?vodocet=${slug}`);
      fireEvent.click(screen.getByRole("button", { name: "← Zpět na seznam" }));
    }
    expect(history.length).toBe(before);
  });

  it("copies the gauge's address", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    show(rivers, "sazava-kacov");
    fireEvent.click(screen.getByRole("button", { name: "Odkaz na tuto stanici" }));
    await waitFor(() => screen.getByRole("button", { name: "Odkaz zkopírován" }));
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/reky/?vodocet=sazava-kacov`);
  });

  it("loads the data itself when the page carries none, and reads the address then", async () => {
    history.replaceState(null, "", "/reky/?vodocet=S%C3%A1zava-K%C3%A1cov");
    render(<RiverApp load={async () => rivers} now={() => now} />);
    await waitFor(() => screen.getByRole("heading", { level: 2 }));
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Sázava");
    expect(location.search).toBe("?vodocet=sazava-kacov");
  });

  it("says so when the data cannot be loaded", async () => {
    render(<RiverApp load={() => Promise.reject(new Error("offline"))} now={() => now} />);
    await waitFor(() => screen.getByText("Data se nepodařilo načíst. Zkuste stránku obnovit."));
  });
});

describe("map (river-map spec, Zoom and pan; Which gauges are shown)", () => {
  it("draws no two marks closer than the gap", () => {
    const { container } = show();
    const marks = [...container.querySelectorAll<HTMLElement>(".gauge-mark")];
    expect(marks.length).toBeGreaterThan(100);
    const at = marks.map((m) => [parseFloat(m.style.left), parseFloat(m.style.top)] as const);
    let closest = Infinity;
    for (let i = 0; i < at.length; i++) {
      for (let j = 0; j < i; j++) {
        closest = Math.min(closest, Math.hypot(at[i]![0] - at[j]![0], at[i]![1] - at[j]![1]));
      }
    }
    expect(closest).toBeGreaterThanOrEqual(28 - 0.01);
    expect(countLine(container)).toBe(
      `Zobrazeno ${marks.length} z 660 stanic ve výřezu, přibližte pro další`,
    );
  });

  it("zooms with the buttons between 1× and 8× and returns with Celá ČR", () => {
    const { container } = show();
    const zoomIn = screen.getByRole("button", { name: "Přiblížit" }) as HTMLButtonElement;
    const zoomOut = screen.getByRole("button", { name: "Oddálit" }) as HTMLButtonElement;
    const whole = screen.getByRole("button", { name: "Celá ČR" }) as HTMLButtonElement;
    expect(zoomOut.disabled).toBe(true);
    expect(whole.disabled).toBe(true);
    const inView = () => Number(/(?:z |výřezu: )(\d+)/.exec(countLine(container))![1]);
    fireEvent.click(zoomIn);
    expect(inView()).toBeLessThan(660);
    expect(zoomOut.disabled).toBe(false);
    for (let i = 0; i < 6; i++) fireEvent.click(zoomIn);
    expect(zoomIn.disabled).toBe(true);
    // At 8× whatever is still hidden is only in the list.
    expect(countLine(container)).toMatch(
      /^(Stanic ve výřezu: \d+|Zobrazeno \d+ z \d+ stanic ve výřezu, ostatní jsou v seznamu)$/,
    );
    fireEvent.click(whole);
    expect(inView()).toBe(660);
    expect(zoomIn.disabled).toBe(false);
  });

  it("moves to a basin so that all its gauges are in view", () => {
    const { container } = show();
    fireEvent.change(screen.getByRole("combobox", { name: "Povodí" }), {
      target: { value: "ohre" },
    });
    const inView = Number(/(?:z |výřezu: )(\d+)/.exec(countLine(container))![1]);
    expect(inView).toBeGreaterThanOrEqual(rivers.gauges.filter((g) => g.area === "ohre").length);
    expect(inView).toBeLessThan(300);
  });

  const basinMenu = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Povodí" });
  const choose = (area: string) => fireEvent.change(basinMenu(), { target: { value: area } });
  const highlight = (container: Element) => container.querySelector(".basin");

  it("names every basin in full and keeps the chosen one in the menu", () => {
    show();
    expect([...basinMenu().options].map((o) => o.textContent)).toEqual([
      "Všechna povodí",
      "Povodí Vltavy",
      "Povodí Labe",
      "Povodí Ohře",
      "Povodí Moravy",
      "Povodí Odry",
    ]);
    choose("odry");
    expect(basinMenu().value).toBe("odry");
  });

  it("outlines the chosen basin and dims the gauges outside it", async () => {
    const { container } = show();
    expect(highlight(container)).toBeNull();
    expect(requested.some((url) => url.includes("basins"))).toBe(false);
    choose("ohre");
    await waitFor(() => expect(highlight(container)).not.toBeNull());
    const shapes = JSON.parse(basins) as { areas: Record<string, string> };
    expect(highlight(container)!.getAttribute("d")).toBe(shapes.areas.ohre);

    const area = (mark: Element) =>
      rivers.gauges.find((g) =>
        mark
          .getAttribute("aria-label")!
          .replace(/\u00a0/g, " ")
          .startsWith(`${g.river} – ${g.name}:`),
      )!.area;
    const all = [...container.querySelectorAll(".gauge-mark")];
    const dimmed = all.filter((mark) => mark.classList.contains("outside"));
    expect(dimmed.length).toBeGreaterThan(0);
    expect(dimmed.length).toBeLessThan(all.length);
    for (const mark of all) {
      expect(mark.classList.contains("outside"), mark.getAttribute("aria-label")!).toBe(
        area(mark) !== "ohre",
      );
    }
    // Another basin replaces it, from the file already loaded.
    choose("odry");
    expect(highlight(container)!.getAttribute("d")).toBe(shapes.areas.odry);
    expect(requested.filter((url) => url.includes("basins"))).toHaveLength(1);
  });

  it.each([
    ["the menu's first entry", () => choose("")],
    ["Celá ČR", () => fireEvent.click(screen.getByRole("button", { name: "Celá ČR" }))],
  ])("goes back to the whole country without a highlight by %s", async (_name, reset) => {
    const { container } = show();
    choose("odry");
    await waitFor(() => expect(highlight(container)).not.toBeNull());
    reset();
    expect(highlight(container)).toBeNull();
    expect(container.querySelector(".gauge-mark.outside")).toBeNull();
    expect(basinMenu().value).toBe("");
    expect(zoomOf(container)).toBe(1);
  });

  it("keeps the basin when one of its gauges is chosen in the list", async () => {
    const { container } = show();
    choose("vltavy");
    await waitFor(() => expect(highlight(container)).not.toBeNull());
    openFromList(container, "sazava-kacov");
    expect(basinMenu().value).toBe("vltavy");
    expect(highlight(container)).not.toBeNull();
  });

  it("moves to a gauge chosen in the list, also one that never fits among its neighbours", () => {
    const { container } = show();
    openFromList(container, "sazava-kacov");
    expect(countLine(container)).not.toMatch(/z 660/);
    expect(container.querySelector('.gauge-mark[aria-pressed="true"]')).not.toBeNull();
    expect((screen.getByRole("button", { name: "Oddálit" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  // Review focus 5: the phone is turned, or the window resized, with a card open.
  it("places the marks anew when the map's width changes, and keeps the selection", () => {
    const { container } = show(rivers, "sazava-kacov");
    fireEvent.click(screen.getByRole("button", { name: "Celá ČR" }));
    const wide = container.querySelectorAll(".gauge-mark").length;
    mapWidth = 375;
    fireEvent(window, new Event("resize"));
    const narrow = container.querySelectorAll(".gauge-mark").length;
    expect(wide).toBeGreaterThan(100);
    expect(narrow).toBeLessThan(40);
    expect(narrow).toBeGreaterThan(15);
    expect(countLine(container)).toBe(
      `Zobrazeno ${narrow} z 660 stanic ve výřezu, přibližte pro další`,
    );
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Sázava");
    const selected = container.querySelector<HTMLElement>('.gauge-mark[aria-pressed="true"]')!;
    expect(selected.getAttribute("aria-label")).toContain("Kácov");
    expect(parseFloat(selected.style.left)).toBeLessThan(375);
  });

  // Review focus 5, zoomed in: a phone turned to landscape gets the wide layout and frame.
  it.each([
    ["the layout changes first", "layout"],
    ["the size changes first", "size"],
  ] as const)(
    "keeps the selected gauge in view when a zoomed phone is turned and %s",
    (_order, first) => {
      phoneLayout = true;
      mapWidth = 358;
      const { container } = show(rivers, "sazava-nespeky");
      const pressed = () =>
        container.querySelector<HTMLElement>('.gauge-mark[aria-pressed="true"]');
      expect(zoomOf(container)).toBe(4);
      expect(pressed()).not.toBeNull();

      resizeTo(812, false, first);
      const height = (812 * 505.4) / 880;
      expect(zoomOf(container)).toBe(4);
      expect(pressed(), "the selected mark is drawn").not.toBeNull();
      const [x, y] = placeOf(pressed()!);
      // It was in the middle of the map and still is.
      expect(Math.abs(x! - 812 / 2)).toBeLessThan(2);
      expect(Math.abs(y! - height / 2)).toBeLessThan(2);
      expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Sázava");

      // And back to portrait at 8×.
      fireEvent.click(screen.getByRole("button", { name: "Přiblížit" }));
      expect(zoomOf(container)).toBe(7.2);
      resizeTo(358, true, first);
      const [bx, by] = placeOf(pressed()!);
      expect(Math.abs(bx! - 358 / 2)).toBeLessThan(2);
      expect(Math.abs(by! - (358 * 690) / 880 / 2)).toBeLessThan(2);
    },
  );

  it("keeps the view inside the frame when only the frame's height changes", () => {
    // Vyšší Brod is at the southern border: at 4× the view rests on the frame's lower edge.
    phoneLayout = true;
    mapWidth = 358;
    const { container } = show(rivers, "vltava-vyssi-brod");
    // The layout changes and the width stays: a tablet split view, a browser's zoom.
    phoneLayout = false;
    act(() => layoutListeners.forEach((listener) => listener()));
    const height = (358 * 505.4) / 880;
    const transform = container
      .querySelector(".zoom-map svg.layers > g")!
      .getAttribute("transform")!;
    const [, ty] = /translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/.exec(transform)!.slice(1);
    const scale = Number(/scale\(([\d.]+)\)/.exec(transform)![1]);
    // The frame's lower edge is not above the map's lower edge.
    expect(Number(ty) + scale * 505.4).toBeGreaterThanOrEqual(height - 0.5);
    const mark = container.querySelector<HTMLElement>('.gauge-mark[aria-pressed="true"]')!;
    expect(placeOf(mark)[1]!).toBeLessThanOrEqual(height);
  });

  it("draws no other mark within the gap of a selected gauge that does not fit", () => {
    // Two gauges at Vyšní Lhoty stand on the same spot; the less important one never fits.
    const { container } = show(rivers, "privadec-moravka-zermanice-vysni-lhoty-privadec");
    const pressed = container.querySelector<HTMLElement>('.gauge-mark[aria-pressed="true"]')!;
    expect(pressed.getAttribute("aria-label")).toContain("Vyšní Lhoty přivaděč");
    const [x, y] = placeOf(pressed);
    const others = [...container.querySelectorAll<HTMLElement>(".gauge-mark")].filter(
      (mark) => mark !== pressed,
    );
    expect(others.length).toBeGreaterThan(3);
    for (const mark of others) {
      const [ox, oy] = placeOf(mark);
      expect(
        Math.hypot(ox! - x!, oy! - y!),
        mark.getAttribute("aria-label")!,
      ).toBeGreaterThanOrEqual(28 - 0.01);
    }
    // The gauge it hides is still counted as not shown, and is in the list.
    expect(countLine(container)).toMatch(/^Zobrazeno \d+ z \d+ stanic ve výřezu/);
  });

  it("jumps on a double click when reduced motion is set", () => {
    const { container } = show();
    fireEvent.dblClick(container.querySelector(".zoom-map")!, { clientX: 500, clientY: 280 });
    expect(zoomOf(container)).toBe(2);
  });

  it("asks for the finer rivers only once the map is at 2×", async () => {
    show();
    await waitFor(() => expect(requested.some((u) => u.includes("geometry.json"))).toBe(true));
    expect(requested.some((u) => u.includes("rivers-detail"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Přiblížit" }));
    fireEvent.click(screen.getByRole("button", { name: "Přiblížit" }));
    await waitFor(() => expect(requested.some((u) => u.includes("rivers-detail"))).toBe(true));
  });
});
