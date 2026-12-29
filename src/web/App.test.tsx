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
let basins: string;
/** What the map measures; happy-dom lays nothing out. */
let mapWidth: number;
let phoneLayout: boolean;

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
  basins = await readFile(join(root, "public/map/basins.json"), "utf8");
});

beforeEach(() => {
  history.replaceState(null, "", "/");
  histories = {};
  requested = [];
  vi.stubGlobal("fetch", async (url: string) => {
    requested.push(url);
    if (url.includes("basins")) return new Response(basins);
    if (url.includes("rivers-detail")) return new Response("{}");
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
  mapWidth = 880;
  phoneLayout = false;
  // No animation, so the map jumps and the tests need no timers.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches:
      query.includes("prefers-reduced-motion") || (query.includes("max-width") && phoneLayout),
    addEventListener() {},
    removeEventListener() {},
  }));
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
    // The card takes the list's place, as on the river page.
    expect(document.querySelector(".list-scroll")!.closest("[hidden]")).not.toBeNull();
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
    fireEvent.click(screen.getByRole("link", { name: "← Zpět na seznam" }));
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
    expect(document.querySelectorAll(".row")).toHaveLength(117);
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
    expect(
      links.map((a) => [a.querySelector(".label")!.textContent, a.getAttribute("href")]),
    ).toEqual([
      ["Nádrže", "/"],
      ["Řeky", "/reky/"],
    ]);
    expect(links.map((a) => a.getAttribute("aria-current"))).toEqual(["page", null]);
    expect(links.map((a) => a.querySelector(".about")!.textContent)).toEqual([
      "naplnění 117 přehrad",
      "průtoky na 548 stanicích",
    ]);
  });

  it("states that the site is unofficial and names the sources (data-transparency spec)", async () => {
    await renderApp();
    const footer = text(screen.getByRole("contentinfo"));
    expect(footer).toContain("Povodí Vltavy, Labe, Ohře, Moravy a Odry");
    expect(footer).toContain("Neoficiální projekt");
    expect(footer).toContain("bez záruky");
  });
});

/** The rows of the list, by station name. */
const rowNames = () => [...document.querySelectorAll(".row .name")].map((el) => el.textContent!);
const listCount = () => text(document.querySelector(".list-count")!);
const circle = (name: string) =>
  screen.getByRole<HTMLElement>("button", { name: new RegExp(`^${name}:`) });
const circles = () => [...document.querySelectorAll<HTMLElement>(".resbtn")];
const drawn = () => waitFor(() => expect(circles().length).toBeGreaterThan(0));
const zoomOf = () => Number(document.querySelector<HTMLElement>(".zoom-map")!.dataset.zoom);
const placeOf = (el: HTMLElement) => [parseFloat(el.style.left), parseFloat(el.style.top)] as const;
const chooseBasin = (value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Povodí" }), { target: { value } });
const search = (value: string) =>
  fireEvent.input(screen.getByRole("searchbox", { name: "Hledat nádrž nebo řeku" }), {
    target: { value },
  });

describe("counts as a filter (map-controls spec, Counts above the map)", () => {
  const counts = () => screen.getByRole("list", { name: "Počty nádrží podle stavu" });
  const chip = (name: RegExp) => within(counts()).getByRole("button", { name });

  it("narrows the map and the list to one status, and clears on a second press", async () => {
    await renderApp();
    await drawn();
    const low = chip(/nízká zásoba$/);
    const count = Number(/^\d+/.exec(text(low))![0]);
    expect(low.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(low);
    expect(low.getAttribute("aria-pressed")).toBe("true");
    expect(rowNames()).toHaveLength(count);
    expect(circles()).toHaveLength(count);
    for (const c of circles()) expect(c.getAttribute("aria-label")).toContain("nízká zásoba");
    fireEvent.click(low);
    expect(low.getAttribute("aria-pressed")).toBe("false");
    expect(rowNames()).toHaveLength(117);
  });

  it("takes the three statuses outside the rating together", async () => {
    await renderApp();
    const outside = chip(/mimo hodnocení$/);
    fireEvent.click(outside);
    expect(rowNames()).toHaveLength(Number(/^\d+/.exec(text(outside))![0]));
    const words = [...document.querySelectorAll(".row .meta")].map((el) => text(el));
    for (const line of words) expect(line).toMatch(/· (bez dat|plánované snížení|jen hladina)$/);
  });

  it("explains the marks under the map without repeating the counts", async () => {
    await renderApp();
    const counted = within(counts())
      .getAllByRole("button")
      .map((b) => /^\d+/.exec(text(b))![0]);
    expect(text(screen.getByRole("list", { name: "Legenda" }))).not.toMatch(
      new RegExp(`\\b(${counted.join("|")})\\b(?!–| %)`),
    );
    expect(within(screen.getByRole("list", { name: "Legenda" })).queryByRole("button")).toBeNull();
  });
});

describe("search and list (station-list spec)", () => {
  it("finds reservoirs by name or river without diacritics and counts them", async () => {
    await renderApp();
    expect(listCount()).toBe("117 nádrží");
    search("orlik");
    expect(rowNames()).toEqual(["VD Orlík"]);
    expect(listCount()).toBe("1 nádrž");
    search("ZELIVKA");
    expect(rowNames()).toContain("VD Švihov (Želivka)");
    search("moravice");
    expect(rowNames()).toContain("VD Slezská Harta");
    expect(listCount()).toMatch(/^[234] nádrže$/);
    // Only groups with something in them, each with the number of its rows.
    expect(document.querySelectorAll(".group")).toHaveLength(1);
    expect(text(document.querySelector(".group h2")!)).toBe(`Povodí Odry${rowNames().length}`);
  });

  it("says when nothing matches", async () => {
    await renderApp();
    search("xyzxyz");
    expect(listCount()).toBe("0 nádrží");
    screen.getByText("Nic neodpovídá. Zkuste jiný název nebo zrušte filtr.");
  });

  it("narrows to the reservoirs in the map's view", async () => {
    await renderApp();
    await drawn();
    const inView = screen.getByRole("checkbox", { name: "Jen nádrže ve výřezu mapy" });
    fireEvent.click(inView);
    // Four have no known place, so no part of the map shows them.
    expect(rowNames()).toHaveLength(113);
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Přiblížit" }));
    expect(rowNames().length).toBeLessThan(40);
    expect(rowNames().length).toBeGreaterThan(0);
    fireEvent.click(inView);
    expect(rowNames()).toHaveLength(117);
  });
});

describe("card in place of the list (station-detail spec)", () => {
  it.each([
    [
      "the link back",
      () => fireEvent.click(screen.getByRole("link", { name: "← Zpět na seznam" })),
    ],
    ["Escape", () => fireEvent.keyDown(document, { key: "Escape" })],
  ])("closes by %s and gives the address back to the map", async (_how, close) => {
    await renderApp();
    fireEvent.click(screen.getByRole("link", { name: /^VD Orlík/ }));
    expect(location.pathname).toBe("/nadrz/orlik/");
    close();
    expect(document.getElementById("card-title")).toBeNull();
    expect(rowNames()).toHaveLength(117);
    expect(location.pathname).toBe("/");
  });

  it("keeps the search, the filter and the basin while a card is open", async () => {
    await renderApp();
    await drawn();
    chooseBasin("vltavy");
    const low = screen.getByRole("button", { name: /^\d+ nízká zásoba$/ });
    fireEvent.click(low);
    search("vltava");
    const before = rowNames();
    expect(before).toContain("VD Orlík");
    fireEvent.click(screen.getByRole("link", { name: /^VD Orlík/ }));
    fireEvent.click(screen.getByRole("link", { name: "← Zpět na seznam" }));
    expect(rowNames()).toEqual(before);
    expect(low.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Povodí" }).value).toBe(
      "vltavy",
    );
    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("vltava");
  });

  it("lets go of the circle when its row leaves the list under the pointer", async () => {
    await renderApp();
    await drawn();
    fireEvent.mouseEnter(screen.getByRole("link", { name: /^VD Hněvkovice/ }));
    expect(document.querySelector(".map-label.hovered")).not.toBeNull();
    search("orlik");
    await waitFor(() => expect(document.querySelector(".map-label.hovered")).toBeNull());
  });

  it("gives the page the map's title and address when a station's page is closed", async () => {
    document.head.innerHTML =
      '<title>VD Orlík</title><link rel="canonical" href="https://stavvody.cz/nadrz/orlik/" />';
    await renderApp();
    fireEvent.click(screen.getByRole("link", { name: /^VD Orlík/ }));
    fireEvent.click(screen.getByRole("link", { name: "← Zpět na seznam" }));
    expect(document.title).toBe("Stav vody v přehradách – hladiny a naplnění nádrží v ČR");
    expect(document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href).toBe(
      "https://stavvody.cz/",
    );
  });

  it("has no tabs", async () => {
    await renderApp();
    expect(document.querySelector(".tabs")).toBeNull();
  });
});

describe("zoom, pan and basins (map-controls spec)", () => {
  const areaOf = (name: string) => latest.stations.find((s) => s.name === name)!.basin;
  const nameOf = (el: Element) => el.getAttribute("aria-label")!.split(":")[0]!;

  it("zooms with the buttons between 1× and 8× and returns with Celá ČR", async () => {
    await renderApp();
    await drawn();
    const closer = screen.getByRole<HTMLButtonElement>("button", { name: "Přiblížit" });
    const away = screen.getByRole<HTMLButtonElement>("button", { name: "Oddálit" });
    const whole = screen.getByRole<HTMLButtonElement>("button", { name: "Celá ČR" });
    expect([away.disabled, whole.disabled]).toEqual([true, true]);
    const all = circles().length;
    for (let i = 0; i < 6; i++) fireEvent.click(closer);
    expect(zoomOf()).toBe(8);
    expect(closer.disabled).toBe(true);
    expect(circles().length).toBeLessThan(all);
    fireEvent.click(whole);
    expect(zoomOf()).toBe(1);
    expect(circles()).toHaveLength(all);
  });

  it("brings the circles to their true places as the map is zoomed in", async () => {
    await renderApp();
    await drawn();
    // The dam the layout pushes furthest from where it stands.
    const shift = (s: Latest["stations"][number]) =>
      s.place && s.desktop ? Math.hypot(s.desktop.x - s.place.x, s.desktop.y - s.place.y) : 0;
    const pushed = [...latest.stations].sort((a, b) => shift(b) - shift(a))[0]!;
    expect(shift(pushed)).toBeGreaterThan(5);
    const [x, y] = placeOf(circle(pushed.name.replace(/[()]/g, "\\$&")));
    expect(x).toBeCloseTo(pushed.desktop!.x, 1);
    expect(y).toBeCloseTo(pushed.desktop!.y, 1);

    // Zoomed in first: a station chosen in the list then comes to the middle of the map.
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByRole("button", { name: "Přiblížit" }));
    search(pushed.name);
    fireEvent.click(document.querySelector(".row")!);
    const [, tx, ty, k] = /translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/
      .exec(document.querySelector(".zoom-map svg > g")!.getAttribute("transform")!)!
      .map(Number);
    const place = { x: tx! + k! * pushed.place!.x, y: ty! + k! * pushed.place!.y };
    const [zx, zy] = placeOf(document.querySelector('.resbtn[aria-pressed="true"]')!);
    // Kilometres on the ground: the push is a few pixels at 1× and far less of the map at 8×.
    expect(Math.hypot(zx - place.x, zy - place.y) / k!).toBeLessThan(shift(pushed) / 3);
  });

  it("shows all of a Povodí's reservoirs, outlines the basin and narrows the list", async () => {
    await renderApp();
    await drawn();
    expect(requested.some((url) => url.includes("basins"))).toBe(false);
    chooseBasin("ohre");
    await waitFor(() => expect(document.querySelector(".basin")).not.toBeNull());
    expect(zoomOf()).toBeGreaterThan(1);
    const ohre = latest.stations.filter((s) => s.basin === "ohre");
    expect(rowNames()).toHaveLength(ohre.length);
    expect(listCount()).toBe(`${ohre.length} nádrží`);
    expect([...document.querySelectorAll(".group h2")].map(text)).toEqual([
      `Povodí Ohře${ohre.length}`,
    ]);
    // Some of them lie outside the river's own basin: they are its Povodí's all the same.
    const bright = circles().filter((c) => !c.classList.contains("outside"));
    expect(bright.map(nameOf).sort()).toEqual(
      ohre
        .filter((s) => s.desktop)
        .map((s) => s.name)
        .sort(),
    );
    for (const c of circles().filter((c) => c.classList.contains("outside")))
      expect(areaOf(nameOf(c))).not.toBe("ohre");
    chooseBasin("");
    expect(document.querySelector(".basin")).toBeNull();
    expect(zoomOf()).toBe(1);
    expect(rowNames()).toHaveLength(117);
  });

  it("moves to a reservoir chosen in the list only when it is out of view", async () => {
    await renderApp();
    await drawn();
    fireEvent.click(screen.getByRole("link", { name: /^VD Orlík/ }));
    expect(zoomOf()).toBe(1);
    fireEvent.click(screen.getByRole("link", { name: "← Zpět na seznam" }));
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByRole("button", { name: "Přiblížit" }));
    const zoomed = zoomOf();
    expect(screen.queryByRole("button", { name: /^VD Slezská Harta:/ })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: /^VD Slezská Harta/ }));
    expect(circle("VD Slezská Harta").getAttribute("aria-pressed")).toBe("true");
    expect(zoomOf()).toBe(zoomed);
  });

  it("keeps the chosen reservoir on the map when the filter leaves it out", async () => {
    await renderApp();
    await drawn();
    fireEvent.click(screen.getByRole("link", { name: /^VD Slezská Harta/ }));
    fireEvent.click(screen.getByRole("button", { name: /^\d+ nízká zásoba$/ }));
    expect(circle("VD Slezská Harta").getAttribute("aria-pressed")).toBe("true");
  });

  it("asks for the finer rivers only once the map is at 2×", async () => {
    await renderApp();
    await drawn();
    expect(requested.some((u) => u.includes("rivers-detail"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Přiblížit" }));
    fireEvent.click(screen.getByRole("button", { name: "Přiblížit" }));
    await waitFor(() => expect(requested.some((u) => u.includes("rivers-detail"))).toBe(true));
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
    fireEvent.click(screen.getByRole("link", { name: "← Zpět na seznam" }));
    fireEvent.click(screen.getByRole("link", { name: /^VD Orlík/ }));
    await chart();
    arrive(HARTA);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(reading(await chart())).toBe("22. 11. 2026: 21,0 %");
  });
});
