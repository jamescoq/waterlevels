import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { INDEXNOW_KEY, INDEXNOW_KEY_PATH, VERSIONS_PATH } from "../src/site/indexnow.ts";

/** The fixture data is from 22 November 2026; freeze the page's clock on that day. */
const FIXTURE_DAY = new Date("2026-11-22T12:00:00+01:00");

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXTURE_DAY);
});

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 640;

const openList = async (page: Page) => {
  const listTab = page.getByRole("button", { name: /^(Všechny nádrže|Seznam)$/ });
  if ((await listTab.getAttribute("aria-pressed")) !== "true") await listTab.click();
};

const selectFromList = async (page: Page, name: RegExp) => {
  await openList(page);
  await page.locator(".row").filter({ hasText: name }).first().click();
};

/** Title of the open station card. */
const cardTitle = (page: Page) => page.locator("#card-title");

test.describe("station pages and shared links (search-visibility spec, station-detail spec)", () => {
  test("a station page opens with its card", async ({ page }) => {
    await page.goto("/nadrz/slezska-harta/");
    await expect(cardTitle(page)).toHaveText("VD Slezská Harta");
    await expect(page).toHaveTitle(
      "VD Slezská Harta – aktuální stav vody, hladina a naplnění | Stav nádrží",
    );
  });

  test("an old shared link opens the station and becomes its page address", async ({ page }) => {
    await page.goto("/?stanice=pod-slezska-harta");
    await expect(cardTitle(page)).toHaveText("VD Slezská Harta");
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe("/nadrz/slezska-harta/");
  });

  test("ignore an unknown station without an error page", async ({ page }) => {
    const response = await page.goto("/?stanice=neexistuje");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // No station card is open.
    await expect(cardTitle(page)).toHaveCount(0);
    expect(new URL(page.url()).search).toBe("");
  });

  test("an unknown station page gets the 404 page", async ({ page }) => {
    const response = await page.goto("/nadrz/neexistuje/");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stránka nenalezena");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    await page.getByRole("link", { name: "Zpět na mapu nádrží" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("selecting a station puts its page in the address", async ({ page }) => {
    await page.goto("/");
    await selectFromList(page, /Slezská Harta/);
    await expect(cardTitle(page)).toHaveText("VD Slezská Harta");
    expect(new URL(page.url()).pathname).toBe("/nadrz/slezska-harta/");
  });

  test("the back button leaves the site instead of stepping through selections", async ({
    page,
  }) => {
    await page.goto("data:text/html,<title>start</title>start");
    await page.goto("/");
    for (const name of [/Slezská Harta/, /Lipno 1/, /Orlík/, /Vranov/, /Rozkoš/]) {
      await selectFromList(page, name);
      await expect(cardTitle(page)).toHaveText(name);
    }
    expect(new URL(page.url()).pathname).toBe("/nadrz/rozkos/");
    await page.goBack();
    expect(page.url()).toMatch(/^data:text\/html/);
  });
});

test.describe("keyboard use (site-accessibility spec, tasks 8.9)", () => {
  test("select a station, switch tabs and reach the links with the keyboard alone", async ({
    page,
  }) => {
    await page.goto("/");
    // Tab until a station circle or list row has focus, then open it with Enter.
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const focused = await page.evaluate(() => document.activeElement?.className ?? "");
      if (/\b(resbtn|row)\b/.test(focused)) break;
    }
    await page.keyboard.press("Enter");
    await expect(cardTitle(page)).toBeVisible();
    await expect(page.locator(":focus-visible, :focus")).toHaveCount(1);
    // The card's links are reachable.
    const reached = new Set<string>();
    for (let i = 0; i < 200 && reached.size < 2; i++) {
      await page.keyboard.press("Tab");
      const label = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
      if (/Živá data na webu Povodí|Odkaz na tuto nádrž/.test(label)) reached.add(label);
    }
    expect([...reached].sort()).toEqual(["Odkaz na tuto nádrž", "Živá data na webu Povodí"]);
  });
});

test.describe("accessibility checks (tasks 8.9)", () => {
  const axe = (page: Page) => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]);

  test("no violations on the start page", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".resbtn").first()).toBeVisible();
    const { violations } = await axe(page).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.length}× ${v.help}`)).toEqual([]);
  });

  test("no violations on a station page without data", async ({ page }) => {
    await page.goto("/nadrz/flaje/");
    await expect(cardTitle(page)).toHaveText("VD Fláje");
    const { violations } = await axe(page).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.length}× ${v.help}`)).toEqual([]);
  });

  test("no violations on a station page", async ({ page }) => {
    await page.goto("/nadrz/orlik/");
    await expect(page.locator(".history")).toBeVisible();
    const { violations } = await axe(page).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.length}× ${v.help}`)).toEqual([]);
  });
});

test.describe("fill history (station-detail spec)", () => {
  test("pointing at a day or using the arrow keys reads it", async ({ page }) => {
    await page.goto("/nadrz/slezska-harta/");
    const chart = page.getByRole("slider", { name: "Naplnění po dnech" });
    await chart.scrollIntoViewIfNeeded();
    const box = (await chart.boundingBox())!;
    const at = { position: { x: 1, y: box.height / 2 } };
    await (isPhone(page) ? chart.tap(at) : chart.hover(at));
    await expect(page.locator(".history-reading")).toHaveText(/^19\.\s10\.\s2026: \d+,\d\s%$/);
    await chart.focus();
    await page.keyboard.press("End");
    await expect(page.locator(".history-reading")).toHaveText(/^22\.\s11\.\s2026: /);
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".history-reading")).toHaveText(/^21\.\s11\.\s2026: /);
  });

  test("the card keeps its height when the chart arrives", async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/data/history/**", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/nadrz/slezska-harta/");
    const height = () =>
      page.locator(".card").evaluate((card) => card.getBoundingClientRect().height);
    await expect(page.locator(".history-loading")).toBeAttached();
    const before = await height();
    release();
    await expect(page.locator(".history")).toBeVisible();
    expect(Math.abs((await height()) - before)).toBeLessThanOrEqual(24);
  });
});

test.describe("layout (site-availability spec)", () => {
  test("nothing overflows the screen width", async ({ page }) => {
    await page.goto("/nadrz/orlik/");
    await expect(page.locator(".history")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });

  test("the page ends at the footer, with no empty space to scroll into", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^(Všechny nádrže|Seznam)$/ }).click();
    await expect(page.locator(".list .row").first()).toBeVisible();
    const { footerBottom, pageHeight } = await page.evaluate(() => ({
      footerBottom:
        document.querySelector(".site-footer")!.getBoundingClientRect().bottom + scrollY,
      pageHeight: document.documentElement.scrollHeight,
    }));
    // The page's own bottom padding is allowed; a list unrolled below the footer is not.
    expect(pageHeight).toBeLessThanOrEqual(Math.ceil(footerBottom) + 80);
  });

  test("phones show the map above the sheet, which opens on the list", async ({ page }) => {
    test.skip(!isPhone(page), "phone layout only");
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Seznam", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const map = await page.getByRole("region", { name: "Mapa nádrží" }).boundingBox();
    const sheet = await page
      .getByRole("complementary", { name: "Detail a seznam nádrží" })
      .boundingBox();
    expect(map!.y + map!.height).toBeLessThanOrEqual(sheet!.y);
    await page.locator(".resbtn").first().click();
    await expect(page.getByRole("button", { name: "Detail" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("list rows are at least 44 px tall", async ({ page }) => {
    await page.goto("/");
    await openList(page);
    const heights = await page
      .locator(".row")
      .evaluateAll((rows) => rows.map((r) => r.getBoundingClientRect().height));
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
  });

  test("on localhost a page load only requests the site's own files", async ({ page }) => {
    const foreign: string[] = [];
    page.on("request", (r) => {
      if (!r.url().startsWith("http://localhost:4173") && !r.url().startsWith("data:"))
        foreign.push(r.url());
    });
    await page.goto("/");
    await selectFromList(page, /Slezská Harta/);
    await page.waitForTimeout(1500);
    expect(foreign).toEqual([]);
  });
});

test.describe("visit counting (visit-statistics spec, tasks 8.11)", () => {
  /** Serve the local build as https://stavvody.cz and record requests to the counter. */
  const asProduction = async (page: Page, counter: "ok" | "blocked") => {
    const counted: string[] = [];
    await page.route("https://stavvody.cz/**", async (route) => {
      const url = new URL(route.request().url());
      const response = await route.fetch({
        url: `http://localhost:4173${url.pathname}${url.search}`,
      });
      await route.fulfill({ response });
    });
    await page.route("https://stavvody.goatcounter.com/**", async (route) => {
      counted.push(route.request().url());
      if (counter === "blocked") await route.abort("blockedbyclient");
      else await route.fulfill({ status: 204 });
    });
    return counted;
  };

  test("a page load on stavvody.cz is counted once; selecting stations adds nothing", async ({
    page,
  }) => {
    const counted = await asProduction(page, "ok");
    await page.goto("https://stavvody.cz/nadrz/orlik/");
    await expect(cardTitle(page)).toHaveText("VD Orlík");
    await selectFromList(page, /Slezská Harta/);
    await page.clock.runFor(4000);
    await expect.poll(() => counted.length).toBe(1);
    expect(new URL(counted[0]!).searchParams.get("p")).toBe("/nadrz/orlik/");
    const cookies = await page.context().cookies();
    expect(cookies).toEqual([]);
  });

  test("an old shared link is counted as the station page", async ({ page }) => {
    const counted = await asProduction(page, "ok");
    await page.goto("https://stavvody.cz/?stanice=pvl-orlik");
    await expect(cardTitle(page)).toHaveText("VD Orlík");
    await page.clock.runFor(4000);
    await expect.poll(() => counted.length).toBe(1);
    expect(new URL(counted[0]!).searchParams.get("p")).toBe("/nadrz/orlik/");
  });

  test("the site works with the counter blocked", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await asProduction(page, "blocked");
    await page.goto("https://stavvody.cz/");
    await page.clock.runFor(4000);
    await selectFromList(page, /Slezská Harta/);
    await expect(cardTitle(page)).toHaveText("VD Slezská Harta");
    expect(errors).toEqual([]);
  });
});

test.describe("prerendered pages (search-visibility spec, Readable without JavaScript)", () => {
  test("the built HTML already has the headline, every station and the answers", async ({
    request,
  }) => {
    const html = await (await request.get("/")).text();
    const text = html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    expect(text).toContain("V 41 z 117 nádrží je zásoba vody nad 70 %");
    expect(html).toContain("VD Slezská Harta");
    expect(html).toContain("Časté otázky");
    expect(html).toContain('<link rel="canonical" href="https://stavvody.cz/" />');
    expect(html).toContain('"@type":"Dataset"');
  });

  test("a page reads without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/nadrz/orlik/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("VD Orlík");
    await expect(page.locator("#headline")).toContainText("nádrží");
    await expect(page.getByRole("heading", { name: "Časté otázky" })).toBeVisible();
    await context.close();
  });

  test("without JavaScript a list row leads to the station's page", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    await page.locator(".row").filter({ hasText: "VD Orlík" }).click();
    await expect(page).toHaveURL(/\/nadrz\/orlik\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("VD Orlík");
    await context.close();
  });

  test("the headline looks the same as the main heading and beside an open card", async ({
    page,
  }) => {
    const look = () =>
      page.locator("#headline").evaluate((el) => {
        const { fontFamily, fontSize, fontWeight, lineHeight, color, margin } =
          getComputedStyle(el);
        const accent = getComputedStyle(el.querySelector(".accent")!).color;
        return { fontFamily, fontSize, fontWeight, lineHeight, color, margin, accent };
      });
    await page.goto("/");
    const alone = await look();
    await selectFromList(page, /VD Orlík/);
    await expect(cardTitle(page)).toHaveText("VD Orlík");
    expect(await look()).toEqual(alone);
  });

  test("the loading skeleton never appears and the content stays", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { skeletonSeen: boolean };
      w.skeletonSeen = false;
      new MutationObserver(() => {
        if (document.querySelector(".skeleton")) w.skeletonSeen = true;
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto("/");
    const before = await page.locator("h1").textContent();
    await expect(page.locator(".resbtn").first()).toBeVisible();
    expect(
      await page.evaluate(() => (window as unknown as { skeletonSeen: boolean }).skeletonSeen),
    ).toBe(false);
    expect(await page.locator("h1").textContent()).toBe(before);
  });

  test("robots.txt, sitemap.xml, llms.txt and stav.md are served", async ({ request }) => {
    expect(await (await request.get("/robots.txt")).text()).toContain(
      "Sitemap: https://stavvody.cz/sitemap.xml",
    );
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap.match(/<loc>/g)).toHaveLength(120);
    expect(sitemap).toContain("<loc>https://stavvody.cz/reky/</loc>");
    expect(sitemap).toContain("<loc>https://stavvody.cz/nadrz/orlik/</loc>");
    expect(await (await request.get("/llms.txt")).text()).toMatch(/^# Stav nádrží/);
    expect(await (await request.get("/stav.md")).text()).toContain("[VD Orlík]");
    for (const image of ["/og.png", "/og-reky.png"])
      expect((await request.get(image)).headers()["content-type"]).toBe("image/png");
  });

  test("the key and the page versions for reports to search engines are served", async ({
    request,
  }) => {
    expect(await (await request.get(INDEXNOW_KEY_PATH)).text()).toBe(INDEXNOW_KEY);
    const versions = (await (await request.get(VERSIONS_PATH)).json()) as Record<string, string>;
    const sitemap = await (await request.get("/sitemap.xml")).text();
    const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
    expect(Object.keys(versions).sort()).toEqual(pages.sort());
  });
});

test.describe("methodology page (data-transparency spec, tasks 9.3)", () => {
  test("is linked from the footer and covers every required topic", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Jak data vznikají a co znamenají barvy" }).click();
    await expect(page).toHaveURL(/\/metodika\/$/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://stavvody.cz/metodika/",
    );
    const headings = await page.getByRole("heading", { level: 2 }).allTextContents();
    expect(headings).toEqual([
      "Neoficiální projekt",
      "Odkud data pocházejí",
      "Vývoj naplnění",
      "Prostory v nádrži",
      "Jak určujeme stav nádrže",
      "Proč plánované snížení nehodnotíme",
      "Souhrnná čísla",
      "Změna od včerejška",
      "Mapa",
      "Řeky",
      "Počítání návštěv",
      "Mapové podklady a licence",
    ]);
    await expect(page.locator("#reky")).toBeVisible();
    await expect(
      page.getByText("Průtok, který stanice překračuje méně než 90 dní průměrného roku."),
    ).toBeVisible();
    await expect(page.getByText("přispěvatelé OpenStreetMap")).toBeVisible();
    await expect(page.getByText(/produced using Copernicus\s+WorldDEM-90/)).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.length}× ${v.help}`)).toEqual([]);
  });
});
