// @vitest-environment happy-dom
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { NBSP } from "./format.ts";
import { buildLatest } from "../derive/latest.ts";
import { collect, type PageFetcher } from "../scraper/collect.ts";
import { loadRegistry } from "../scraper/output.ts";
import { SOURCES } from "../scraper/sources.ts";
import type { History } from "../shared/history.ts";
import type { Latest } from "../shared/latest.ts";
import { stationPath } from "../shared/pages.ts";
import type { OverridesFile, StationsFile } from "../shared/registry.ts";
import type { Snapshot } from "../shared/snapshot.ts";

const root = join(import.meta.dirname, "../..");
const now = new Date("2026-11-22T11:00:00+01:00");
let latest: Latest;
let geometry: string;
let registry: StationsFile;
let overrides: OverridesFile;
let today: Snapshot;
/** Fill history the stubbed server has, by station id; none means a file without days. */
type Days = [date: string, fill: number][] | "missing";
let histories: Record<string, Days | Promise<Days>>;
let requested: string[];

const fixtures: PageFetcher = {
  async get(url) {
    const source = SOURCES.find((s) => url.startsWith(new URL("/", s.baseUrl).href))!;
    const page = url.endsWith("Prehled.aspx")
      ? "overview"
      : url.endsWith("Objemy.aspx")
        ? "volumes"
        : null;
    const body = page
      ? await readFile(join(root, "test/fixtures", source.code, `${page}.html`), "utf8")
      : "";
    return {
      url,
      finalUrl: url,
      status: page ? 200 : 404,
      body,
      error: null,
      attempts: 1,
      durationMs: 0,
    };
  },
};

beforeAll(async () => {
  ({ registry, overrides } = await loadRegistry(join(root, "registry")));
  const result = await collect({
    fetcher: fixtures,
    registry,
    overrides,
    now,
    sleep: async () => {},
  });
  if (!result.ok) throw new Error(result.reason);
  today = result.snapshot;
  latest = buildLatest({ registry, overrides, snapshots: [today], now });
  geometry = await readFile(join(root, "public/map/geometry.json"), "utf8");
});

beforeEach(() => {
  history.replaceState(null, "", "/");
  histories = {};
  requested = [];
  vi.stubGlobal("fetch", async (url: string) => {
    requested.push(url);
    const id = /^\/data\/history\/([^/]+)\.json/.exec(url)?.[1];
    if (id === undefined) return new Response(geometry);
    const days = await (histories[id] ?? []);
    if (days === "missing") return new Response("", { status: 404 });
    const history: History = {
      schemaVersion: 1,
      id,
      dates: days.map(([date]) => date),
      fillPct: days.map(([, fill]) => fill),
    };
    return new Response(JSON.stringify(history));
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderApp = async (data: Latest = latest, at: Date = now) => {
  render(<App load={async () => data} now={() => at} />);
  await screen.findByRole("heading", { level: 1 });
};
const text = (el: Element) =>
  (el.textContent ?? "").replaceAll(NBSP, " ").replace(/\s+/g, " ").trim();

describe("App", () => {
  it("leads with the count of reservoirs above 70 % (national-summary spec)", async () => {
    await renderApp();
    expect(text(screen.getByRole("heading", { level: 1 }))).toMatch(
      /^V \d+ z 117 nádrží je zásoba vody nad 70 %$/,
    );
    expect(
      within(document.querySelector(".hero")!).getByText(
        /Souhrnná naplněnost zásobních prostorů je \d+ %\./,
      ),
    ).toBeTruthy();
    const chips = within(
      screen.getByRole("list", { name: "Počty nádrží podle stavu" }),
    ).getAllByRole("listitem");
    expect(chips.map(text).map((t) => t.replace(/^\d+ /, ""))).toEqual([
      "nad zásobní hladinou",
      "vysoká zásoba",
      "střední zásoba",
      "nízká zásoba",
      "mimo hodnocení",
    ]);
  });

  it("lists every station grouped by Povodí (station-list spec)", async () => {
    await renderApp();
    expect(
      screen.getByRole("button", { name: "Všechny nádrže" }).getAttribute("aria-pressed"),
    ).toBe("true");
    const groups = within(document.querySelector(".side-panel")!)
      .getAllByRole("heading", { level: 2 })
      .map((h) => text(h).replace(/\d+$/, "").trim());
    expect(groups).toEqual([
      "Povodí Vltavy",
      "Povodí Labe",
      "Povodí Ohře",
      "Povodí Moravy",
      "Povodí Odry",
    ]);
  });

  it("opens a station's card from the list and puts it in the URL", async () => {
    await renderApp();
    fireEvent.click(screen.getByRole("link", { name: /^VD Slezská Harta/ }));
    await screen.findByRole("heading", { level: 1, name: "VD Slezská Harta" });
    expect(screen.getByRole("button", { name: "Detail nádrže" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(text(document.querySelector(".main-line")!)).toBe("Hladina je 4,9 m pod plnou hladinou");
    expect(
      screen.getByRole("link", { name: "Živá data na webu Povodí" }).getAttribute("href"),
    ).toBe("https://www.pod.cz/portal/Nadrze/cz/pc/Mereni.aspx?id=300021251&oid=1");
    // The address becomes the station's page (search-visibility spec).
    expect(location.pathname).toBe("/nadrz/slezska-harta/");
    expect(location.search).toBe("");
    // Screen readers hear only the name and status (site-accessibility spec).
    expect(text(document.querySelector("[aria-live]")!)).toBe("VD Slezská Harta: Vysoká zásoba");
  });

  it("links every row to its station's page (station-list spec, Rows are links)", async () => {
    await renderApp();
    const rows = within(document.querySelector<HTMLElement>(".list")!).getAllByRole("link");
    expect(rows.map((a) => a.getAttribute("href")).sort()).toEqual(
      latest.stations.map((s) => stationPath(s.id)).sort(),
    );
  });

  it("leaves a click for a new tab to the browser (station-list spec, Rows are links)", async () => {
    await renderApp();
    const row = screen.getByRole("link", { name: /^VD Orlík/ });
    const handled: boolean[] = [];
    // Runs after the row's own handler; stops jsdom from trying to follow the link.
    const record = (event: Event) => {
      handled.push(event.defaultPrevented);
      event.preventDefault();
    };
    window.addEventListener("click", record);
    for (const key of ["ctrlKey", "metaKey", "shiftKey"]) fireEvent.click(row, { [key]: true });
    expect(document.getElementById("card-title")).toBeNull();
    fireEvent.click(row);
    window.removeEventListener("click", record);
    expect(handled).toEqual([false, false, false, true]);
    expect(document.getElementById("card-title")?.textContent).toBe("VD Orlík");
  });

  it("has one main heading: the open station, otherwise the headline (search-visibility spec)", async () => {
    await renderApp();
    const main = () => screen.getAllByRole("heading", { level: 1 }).map((h) => h.id);
    expect(main()).toEqual(["headline"]);
    fireEvent.click(screen.getByRole("link", { name: /^VD Orlík/ }));
    expect(main()).toEqual(["card-title"]);
    expect(text(document.getElementById("headline")!)).toMatch(/^V \d+ z 117 nádrží/);
    fireEvent.click(screen.getByRole("button", { name: "Všechny nádrže" }));
    expect(main()).toEqual(["headline"]);
  });

  it("opens an old shared link with its station selected (spec: Open a shared link)", async () => {
    history.replaceState(null, "", "/?stanice=poh-flaje");
    await renderApp();
    await screen.findByRole("heading", { level: 1, name: "VD Fláje" });
    // The old link becomes the station's page.
    expect(location.pathname + location.search).toBe("/nadrz/flaje/");
    expect(
      screen.getByText(
        "Data z Povodí Ohře zatím nestahujeme. Aktuální stav najdete na webu Povodí.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("Aktuální hladinu neznáme")).toBeTruthy();
  });

  it("ignores an unknown station id (spec: Unknown station id)", async () => {
    history.replaceState(null, "", "/?stanice=neexistuje");
    await renderApp();
    // No station card is open, and the unknown id leaves the address.
    expect(document.getElementById("card-title")).toBeNull();
    expect(location.pathname + location.search).toBe("/");
    expect(
      screen.getByRole("button", { name: "Všechny nádrže" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("draws a circle for every placed station", async () => {
    await renderApp();
    await waitFor(() => expect(document.querySelectorAll(".resbtn").length).toBeGreaterThan(100));
    const placed = latest.stations.filter((s) => s.desktop !== null).length;
    expect(document.querySelectorAll(".resbtn")).toHaveLength(placed);
  });

  it("offers the switch to the river map and marks the reservoirs as current (river-map spec)", async () => {
    await renderApp();
    const nav = within(screen.getByRole("banner")).getByRole("navigation", { name: "Mapy" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Nádrže", "/"],
      ["Řeky", "/reky/"],
    ]);
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual(["page", null]);
  });

  it("states that the site is unofficial and names the sources (data-transparency spec)", async () => {
    await renderApp();
    const footer = text(screen.getByRole("contentinfo"));
    expect(footer).toContain("Povodí Vltavy, Labe, Ohře, Moravy a Odry");
    expect(footer).toContain("Neoficiální projekt");
    expect(footer).toContain("bez záruky");
  });
});

describe("App states (tasks 8.6)", () => {
  it("shows a skeleton, not numbers, while the data loads (spec: Slow connection)", () => {
    render(<App load={() => new Promise<Latest>(() => {})} now={() => now} />);
    expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(document.body.textContent).not.toMatch(/\d+ %/);
  });

  it("warns that the data is out of date and greys every station (spec: Old data)", async () => {
    const later = new Date(now.getTime() + 40 * 3600_000);
    await renderApp(latest, later);
    expect(text(screen.getAllByRole("status")[0]!)).toMatch(
      /^Data nejsou aktuální: poslední úspěšné stažení proběhlo 22\. 11\. 2026, \d+:\d\d\./,
    );
    expect(text(screen.getByRole("heading", { level: 1 }))).toBe(
      "Aktuální data nejsou k dispozici.",
    );
  });

  it("shows a notice and no numbers before the first collection (spec: Before the first collection)", async () => {
    const empty = buildLatest({ registry, overrides, snapshots: [], now });
    await renderApp(empty);
    expect(screen.getByText(/^Data zatím nejsou k dispozici\./)).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Počty nádrží podle stavu" })).toBeNull();
    expect(screen.queryByText(/Souhrnná naplněnost/)).toBeNull();
  });

  it("keeps last known values when a source failed for two days (spec: Source failed)", async () => {
    const shift = (iso: string | null) =>
      iso === null ? null : new Date(Date.parse(iso) - 48 * 3600_000).toISOString();
    const twoDaysAgo: Snapshot = {
      ...today,
      date: "2026-11-20",
      fetchedAt: shift(today.fetchedAt)!,
      stations: Object.fromEntries(
        Object.entries(today.stations).map(([id, s]) => [
          id,
          { ...s, measuredAt: shift(s.measuredAt) },
        ]),
      ),
    };
    const failed: Snapshot = {
      ...today,
      sources: { ...today.sources, pla: "failed" },
      sourceReasons: { ...today.sourceReasons, pla: "HTTP 503" },
      stations: Object.fromEntries(
        Object.entries(today.stations).filter(([id]) => !id.startsWith("pla-")),
      ),
    };
    const data = buildLatest({ registry, overrides, snapshots: [twoDaysAgo, failed], now });
    history.replaceState(null, "", "/?stanice=pla-bedrichov");
    await renderApp(data);
    await screen.findByRole("heading", { level: 1, name: "Bedřichov" });
    expect(
      screen.getByText(
        /^Dnešní měření se nepodařilo načíst\. Poslední známé hodnoty jsou z 20\. 11\. 2026\.$/,
      ),
    ).toBeTruthy();
    expect(text(document.querySelector(".values")!)).toContain("773,64 m n. m.");
    expect(text(document.querySelector(".source p")!)).toMatch(/poslední měření 20\. 11\. 2026/);
  });

  it("says the change since yesterday is unknown on the first day (spec: First day)", async () => {
    history.replaceState(null, "", "/?stanice=pod-slezska-harta");
    await renderApp();
    await screen.findByRole("heading", { level: 1, name: "VD Slezská Harta" });
    expect(screen.getByText("Změnu od včerejška neznáme")).toBeTruthy();
  });

  it("opens a station page with its card (search-visibility spec)", async () => {
    history.replaceState(null, "", "/nadrz/slezska-harta/");
    await renderApp();
    await screen.findByRole("heading", { level: 1, name: "VD Slezská Harta" });
    expect(location.pathname).toBe("/nadrz/slezska-harta/");
  });

  it("starts from embedded data without loading or showing the skeleton", async () => {
    const load = vi.fn(async () => latest);
    render(<App load={load} now={() => now} initial={latest} initialSelectedId="pvl-orlik" />);
    expect(document.querySelector(".skeleton")).toBeNull();
    expect(text(document.getElementById("headline")!)).toMatch(/^V \d+ z 117 nádrží/);
    expect(document.getElementById("card-title")?.textContent).toBe("VD Orlík");
    expect(load).not.toHaveBeenCalled();
  });

  it("answers the common questions from the day's data (search-visibility spec)", async () => {
    await renderApp();
    const faq = screen.getByRole("region", { name: "Časté otázky" });
    expect(within(faq).getAllByRole("term").map(text)).toEqual([
      "Jak plné jsou dnes české přehrady?",
      "Ve kterých nádržích je nejméně vody?",
      "Které nádrže jsou nad zásobní hladinou?",
      "Proč jsou některé nádrže na mapě šedé?",
      "Odkud data pocházejí a jak často se aktualizují?",
    ]);
  });

  it("copies the station page's address (search-visibility spec)", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    history.replaceState(null, "", "/nadrz/slezska-harta/");
    await renderApp();
    fireEvent.click(await screen.findByRole("button", { name: "Odkaz na tuto nádrž" }));
    await screen.findByRole("button", { name: "Odkaz zkopírován" });
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/nadrz/slezska-harta/`);
  });
});

describe("fill history (station-detail spec)", () => {
  const HARTA: Days = [
    ["2026-10-23", 80],
    ["2026-10-24", 78.5],
    ["2026-11-21", 76.04],
    ["2026-11-22", 75],
  ];
  const openStation = async (slug: string, data: Latest = latest, at: Date = now) => {
    history.replaceState(null, "", `/nadrz/${slug}/`);
    await renderApp(data, at);
  };
  const chart = () => screen.findByRole("slider", { name: "Naplnění po dnech" });
  const reading = (el: Element) => el.getAttribute("aria-valuetext")!.replaceAll(NBSP, " ");
  const settled = () =>
    waitFor(() => expect(document.querySelector(".history-loading")).toBeNull());

  it("shows the chart with its period, change and extremes", async () => {
    histories["pod-slezska-harta"] = HARTA;
    await openStation("slezska-harta");
    expect(reading(await chart())).toBe("22. 11. 2026: 75,0 %");
    const section = text(screen.getByRole("region", { name: "Vývoj naplnění" }));
    expect(section).toContain("23. 10.22. 11.");
    expect(section).toContain("Za 30 dní: −5 procentních bodů");
    expect(section).toContain("Nejméně 75,0 % (22. 11. 2026), nejvíce 80,0 % (23. 10. 2026).");
    expect(section).toContain("Čárkovaně jsou dny, ze kterých nemáme data.");
  });

  it("reads the measured days with the keyboard", async () => {
    histories["pod-slezska-harta"] = HARTA;
    await openStation("slezska-harta");
    const slider = await chart();
    const press = (key: string) => {
      fireEvent.keyDown(slider, { key });
      return reading(slider);
    };
    expect(press("ArrowRight")).toBe("22. 11. 2026: 75,0 %");
    expect(press("ArrowLeft")).toBe("21. 11. 2026: 76,0 %");
    // The days between have no data and are skipped.
    expect(press("ArrowLeft")).toBe("24. 10. 2026: 78,5 %");
    expect(press("Home")).toBe("23. 10. 2026: 80,0 %");
    expect(press("ArrowLeft")).toBe("23. 10. 2026: 80,0 %");
    expect(press("End")).toBe("22. 11. 2026: 75,0 %");
  });

  it("does not ask for the history of a station without a fill", async () => {
    await openStation("bilsko");
    await screen.findByText("Povodí u této nádrže naplnění neuvádí.");
    expect(document.querySelector(".history, .history-loading")).toBeNull();
    expect(requested.filter((url) => url.includes("history"))).toEqual([]);
  });

  it("shows no chart when fewer than two days were collected", async () => {
    histories["pod-slezska-harta"] = [["2026-11-22", 75]];
    await openStation("slezska-harta");
    await settled();
    expect(screen.queryByText("Vývoj naplnění")).toBeNull();
  });

  it("says so when the history cannot be loaded, and keeps the rest of the card", async () => {
    histories["pod-slezska-harta"] = "missing";
    await openStation("slezska-harta");
    await screen.findByText("Vývoj naplnění se nepodařilo načíst.");
    expect(screen.getByRole("link", { name: "Živá data na webu Povodí" })).toBeTruthy();
  });

  it("keeps the chart of a station without current data and names its period", async () => {
    histories["pod-slezska-harta"] = HARTA;
    await openStation("slezska-harta", latest, new Date(now.getTime() + 40 * 3600_000));
    await chart();
    expect(text(document.querySelector(".history-summary")!)).toBe(
      "Od 23. 10. do 22. 11.: −5 procentních bodů",
    );
  });

  it("ignores a history that arrives after another station was opened", async () => {
    let arrive!: (days: Days) => void;
    histories["pod-slezska-harta"] = new Promise((resolve) => (arrive = resolve));
    histories["pvl-orlik"] = [
      ["2026-11-21", 20],
      ["2026-11-22", 21],
    ];
    await openStation("slezska-harta");
    fireEvent.click(screen.getByRole("button", { name: "Všechny nádrže" }));
    fireEvent.click(screen.getByRole("link", { name: /^VD Orlík/ }));
    await chart();
    arrive(HARTA);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reading(await chart())).toBe("22. 11. 2026: 21,0 %");
  });
});
