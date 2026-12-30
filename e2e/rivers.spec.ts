import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** The fixture collection is moved to 22 November 2026; freeze the page's clock on that day. */
const FIXTURE_DAY = new Date("2026-11-22T12:00:00+01:00");

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXTURE_DAY);
});

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 640;
const map = (page: Page) => page.locator(".zoom-map");
const zoom = async (page: Page) => Number(await map(page).getAttribute("data-zoom"));
const marks = (page: Page) => page.locator(".gauge-mark");
const cardTitle = (page: Page) => page.locator("#card-title");
const openRivers = async (page: Page, address = "/reky/") => {
  await page.goto(address);
  await expect(marks(page).first()).toBeVisible();
};
const openFromList = async (page: Page, name: string) => {
  await page.getByRole("searchbox", { name: "Hledat řeku nebo stanici" }).fill(name);
  await page.locator(".gauge-row").filter({ hasText: name }).first().click();
};
/** Smallest distance between the centres of two marks on screen, in px. */
const smallestGap = (page: Page) =>
  marks(page).evaluateAll((buttons) => {
    const centres = buttons.map((b) => {
      const r = b.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2] as const;
    });
    let least = Infinity;
    for (let i = 0; i < centres.length; i++)
      for (let j = i + 1; j < centres.length; j++)
        least = Math.min(
          least,
          Math.hypot(centres[i]![0] - centres[j]![0], centres[i]![1] - centres[j]![1]),
        );
    return least;
  });

test.describe("river page (river-map spec)", () => {
  test("reads without JavaScript: headline, notes and every gauge", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/reky/");
    await expect(page).toHaveTitle("Stav vody na řekách – průtoky a hladiny v ČR na mapě");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      /^Na \d+ z \d+ stanic je vysoký průtok$/,
    );
    await expect(page.getByText("Neříká, jestli je řeka sjízdná.")).toBeVisible();
    await expect(page.getByText("Stav se načítá jednou denně,")).toBeVisible();
    await expect(page.locator(".gauge-row")).toHaveCount(660);
    // Every row can be read, and the controls that need the script are not offered.
    await expect(page.locator(".gauge-row:visible")).toHaveCount(660);
    await expect(page.getByRole("button", { name: "Zobrazit další" })).toBeHidden();
    await expect(page.getByRole("searchbox")).toBeHidden();
    await expect(page.getByRole("button", { name: "Přiblížit" })).toBeHidden();
    await expect(page.locator(".gauge-row").filter({ hasText: "Kácov" })).toContainText(
      "Běžný průtok",
    );
    await context.close();
  });

  test("the headline has the same size and place as the reservoirs' one", async ({ page }) => {
    const look = () =>
      page.locator("#headline").evaluate((el) => {
        const { fontSize, fontFamily, lineHeight, color } = getComputedStyle(el);
        const accent = getComputedStyle(el.querySelector(".accent")!).color;
        return {
          fontSize,
          fontFamily,
          lineHeight,
          color,
          accent,
          top: el.getBoundingClientRect().top,
        };
      });
    await page.goto("/");
    const reservoirs = await look();
    await openRivers(page);
    expect(await look()).toEqual(reservoirs);
  });

  test("says once a day above the map, visible without scrolling", async ({ page }) => {
    test.skip(isPhone(page), "the spec asks for a desktop screen");
    await openRivers(page);
    await expect(
      page.getByText("Stav se načítá jednou denně, aktuální hodnotu najdete u ČHMÚ nebo Povodí."),
    ).toBeInViewport();
  });

  test("the switch leads to the reservoirs and back and marks the current map", async ({
    page,
  }) => {
    await openRivers(page);
    const nav = page.getByRole("navigation", { name: "Mapy" });
    await expect(nav.getByRole("link", { name: "Řeky" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Nádrže" })).not.toHaveAttribute("aria-current");
    await nav.getByRole("link", { name: "Nádrže" }).click();
    await expect(page).toHaveURL(/:4173\/$/);
    await expect(page.locator(".site-header .brand")).toHaveText("Stav nádrží");
    const back = page.getByRole("navigation", { name: "Mapy" });
    await expect(back.getByRole("link", { name: "Nádrže" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await back.getByRole("link", { name: "Řeky" }).click();
    await expect(page).toHaveURL(/\/reky\/$/);
    await expect(page.locator(".site-header .brand")).toHaveText("Stav řek");
  });

  test("the switch's links are at least 44 px tall on a phone", async ({ page }) => {
    test.skip(!isPhone(page), "phone layout only");
    for (const address of ["/reky/", "/", "/nadrz/orlik/"]) {
      await page.goto(address);
      for (const link of await page
        .getByRole("navigation", { name: "Mapy" })
        .getByRole("link")
        .all())
        expect((await link.boundingBox())!.height, address).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe("gauges of the Povodí (river-map and data-transparency specs)", () => {
  test("Otava – Topělec: the Povodí as the source, the estimate as one text", async ({ page }) => {
    await openRivers(page);
    await openFromList(page, "Topělec");
    await expect(cardTitle(page)).toHaveText("Otava");
    const card = page.getByRole("article");
    await expect(card).toContainText("Zdroj: Povodí Vltavy, data bez záruky, neověřená");
    await expect(card).not.toContainText("ČHMÚ");
    const box = card.locator(".main-line");
    await expect(box).toContainText("Srovnání je odhad");
    // One sentence under the other across the box, not two narrow columns.
    const [note, limits] = await box.evaluate((el) =>
      [...el.children].map((child) => {
        const { top, bottom, left } = child.getBoundingClientRect();
        return { top, bottom, left };
      }),
    );
    expect(limits!.left).toBe(note!.left);
    expect(limits!.top).toBeGreaterThanOrEqual(note!.bottom);
    const { violations } = await new AxeBuilder({ page }).include("article").analyze();
    expect(violations).toEqual([]);
  });

  test("a filled-in flow has both times, each on its own line", async ({ page }) => {
    await openRivers(page, "/reky/?vodocet=labe-nymburk");
    const times = page.getByRole("article").locator(".time");
    await expect(times).toHaveCount(2);
    for (const time of await times.all())
      expect(await time.evaluate((el) => el.getClientRects().length)).toBe(1);
  });
});

test.describe("zooming (river-map spec, Zoom and pan)", () => {
  test("the buttons zoom to 8× and stop; Celá ČR returns", async ({ page }) => {
    await openRivers(page);
    expect(await zoom(page)).toBe(1);
    const closer = page.getByRole("button", { name: "Přiblížit" });
    const whole = page.getByRole("button", { name: "Celá ČR" });
    await expect(whole).toBeDisabled();
    // Each press is one step of 1,8×, also when the map is still moving: 1,8 → 3,24 → 5,83 → 8.
    await closer.click();
    await closer.click();
    await expect.poll(() => zoom(page)).toBe(3.24);
    await closer.click();
    await closer.click();
    await expect.poll(() => zoom(page)).toBe(8);
    await expect(closer).toBeDisabled();
    await whole.click();
    await expect.poll(() => zoom(page)).toBe(1);
    await expect(page.getByRole("button", { name: "Oddálit" })).toBeDisabled();
  });

  test("a press while a slow map still moves is a whole step", async ({ page }) => {
    // Frames 200 ms apart: the 250 ms movement is still going when its time is up.
    await page.addInitScript(() => {
      window.requestAnimationFrame = (draw) =>
        window.setTimeout(() => draw(performance.now()), 200);
    });
    await openRivers(page);
    await page.getByRole("button", { name: "Přiblížit" }).evaluate(async (button) => {
      for (let i = 0; i < 3; i++) {
        (button as HTMLButtonElement).click();
        await new Promise((resolve) => setTimeout(resolve, 260));
      }
    });
    await expect.poll(() => zoom(page)).toBe(5.83);
  });

  test("the wheel zooms to 8× and no further", async ({ page }) => {
    test.skip(isPhone(page), "no mouse wheel on a phone");
    await openRivers(page);
    const box = (await map(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -300);
    await expect.poll(() => zoom(page)).toBe(8);
    await expect(page.getByRole("button", { name: "Přiblížit" })).toBeDisabled();
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(300);
    expect(await zoom(page)).toBe(8);
  });

  test("at 1× the wheel turned down over the map scrolls the page", async ({ page }) => {
    test.skip(isPhone(page), "no mouse wheel on a phone");
    await openRivers(page);
    const box = (await map(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    expect(await zoom(page)).toBe(1);
  });

  // The page moved under the visitor's hand once the map reached either end of the zoom.
  test("the page stays put when wheel zooming reaches 8× and 1×", async ({ page }) => {
    test.skip(isPhone(page), "no mouse wheel on a phone");
    await openRivers(page);
    const box = (await map(page).boundingBox())!;
    const scrolled = () => page.evaluate(() => window.scrollY);
    // Some way down, so the page could move both up and down.
    await page.evaluate(() => window.scrollTo(0, 60));
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 20; i++) await page.mouse.wheel(0, -300);
    await expect.poll(() => zoom(page)).toBe(8);
    for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -300);
    await page.waitForTimeout(300);
    expect(await scrolled()).toBe(60);
    for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 300);
    await expect.poll(() => zoom(page)).toBe(1);
    // A slow visitor too: the pause does not hand the wheel back to the page.
    await page.waitForTimeout(700);
    for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 300);
    await page.waitForTimeout(300);
    expect(await scrolled()).toBe(60);
    // Once the pointer has left the map, the wheel is the page's again, also back over the map.
    await page.mouse.move(box.x + box.width / 2, 5);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 300);
    await expect.poll(scrolled).toBeGreaterThan(100);
    expect(await zoom(page)).toBe(1);
  });

  test("choosing Odry moves the map to that basin and outlines it", async ({ page }) => {
    await openRivers(page);
    await page.getByRole("combobox", { name: "Povodí" }).selectOption({ label: "Povodí Odry" });
    await expect.poll(() => zoom(page)).toBeGreaterThan(1.5);
    await expect(page.locator(".zoom-map .basin")).toBeVisible();
    await expect(page.locator(".gauge-mark.outside").first()).toBeVisible();
    const menu = page.getByRole("combobox", { name: "Povodí" });
    await expect(menu.locator("option:checked")).toHaveText("Povodí Odry");
    // Gauges of the Odra basin are in view, the Vltava's are not.
    await expect(marks(page).filter({ hasText: "" }).first()).toBeVisible();
    const names = await marks(page).evaluateAll((buttons) =>
      buttons.map((b) => b.getAttribute("aria-label") ?? ""),
    );
    expect(names.some((n) => n.startsWith("Odra – "))).toBe(true);
    expect(names.some((n) => n.startsWith("Vltava – "))).toBe(false);
  });

  test("marks never overlap, at 1× and zoomed past 4×", async ({ page }) => {
    await openRivers(page);
    const gap = (page.viewportSize()?.width ?? 1000) < 600 ? 26 : 28;
    expect(await smallestGap(page)).toBeGreaterThanOrEqual(gap - 0.5);
    const closer = page.getByRole("button", { name: "Přiblížit" });
    await closer.click();
    await closer.click();
    await closer.click();
    await expect.poll(() => zoom(page)).toBe(5.83);
    expect(await marks(page).count()).toBeGreaterThan(5);
    expect(await smallestGap(page)).toBeGreaterThanOrEqual(gap - 0.5);
  });

  test("the finer rivers are requested only after zooming in", async ({ page }) => {
    const detail: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("rivers-detail.json")) detail.push(r.url());
    });
    await openRivers(page);
    await page.waitForTimeout(800);
    expect(detail).toEqual([]);
    const closer = page.getByRole("button", { name: "Přiblížit" });
    await closer.click();
    await closer.click();
    await expect.poll(() => detail.length).toBe(1);
  });

  test("from 3× rivers are named along their lines, whole and clear of the marks", async ({
    page,
  }) => {
    await openRivers(page);
    const names = page.locator(".river-names text");
    await expect(names).toHaveCount(0);
    await openFromList(page, "Němčice");
    await expect(names.filter({ hasText: /^Labe$/ }).first()).toBeAttached();
    const { cut, over } = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll(".gauge-mark .mark")].map((m) =>
        m.getBoundingClientRect(),
      );
      const cut: string[] = [];
      const over: string[] = [];
      for (const text of document.querySelectorAll<SVGTextElement>(".river-names text")) {
        const path = text.closest("g")?.querySelector("path");
        if (path && text.getComputedTextLength() > path.getTotalLength()) {
          cut.push(
            `${text.textContent}: ${text.getComputedTextLength()} px on ${path.getTotalLength()}`,
          );
        }
        for (let i = 0; i < text.getNumberOfChars(); i++) {
          const at = text.getStartPositionOfChar(i).matrixTransform(text.getScreenCTM()!);
          if (boxes.some((b) => at.x > b.left && at.x < b.right && at.y > b.top && at.y < b.bottom))
            over.push(text.textContent!);
        }
      }
      return { cut, over };
    });
    expect(cut).toEqual([]);
    expect(over).toEqual([]);
  });

  test("river names do not jump about while the map zooms", async ({ page }) => {
    await openRivers(page);
    await openFromList(page, "Němčice");
    await expect(page.locator(".river-names text").first()).toBeAttached();
    await page.waitForTimeout(800);
    // In every frame of the movement: where each name stands on the drawing under it.
    const jumps = await page.evaluate(async () => {
      const closer = [...document.querySelectorAll("button")].find(
        (b) => (b.getAttribute("aria-label") ?? b.textContent) === "Přiblížit",
      )!;
      const numbers = (el: Element) =>
        el
          .getAttribute("transform")!
          .match(/-?[\d.]+(?:e-?\d+)?/g)!
          .map(Number);
      const places = new Map<Element, [number, number]>();
      const jumps: string[] = [];
      let frames = 0;
      closer.click();
      const start = performance.now();
      while (performance.now() - start < 240) {
        await new Promise(requestAnimationFrame);
        frames += 1;
        const [x, y, scale] = numbers(document.querySelector(".zoom-map .layers > g")!);
        for (const g of document.querySelectorAll(".river-names g")) {
          const [gx, gy] = numbers(g);
          const at: [number, number] = [(gx! - x!) / scale!, (gy! - y!) / scale!];
          const was = places.get(g);
          if (was && Math.hypot(at[0] - was[0], at[1] - was[1]) * scale! > 0.5) {
            jumps.push(g.textContent!);
          }
          places.set(g, at);
        }
      }
      return { jumps, moved: frames > 1 && places.size > 0 };
    });
    expect(jumps).toEqual({ jumps: [], moved: true });
  });

  test("on a phone one finger scrolls the page at 1× and pans the map once zoomed", async ({
    page,
  }) => {
    test.skip(!isPhone(page), "touch only");
    await openRivers(page);
    await map(page).scrollIntoViewIfNeeded();
    const cdp = await page.context().newCDPSession(page);
    /** One finger put on the map's lower part and moved by `dy`. */
    const drag = async (dy: number) => {
      const box = (await map(page).boundingBox())!;
      const x = box.x + box.width / 2;
      const from = box.y + box.height * 0.7;
      const point = (y: number) => [{ x, y, id: 1 }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(from) });
      for (let step = 1; step <= 8; step++)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: point(from + (dy * step) / 8),
        });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    const transform = () => page.locator(".zoom-map svg.layers > g").getAttribute("transform");

    const scrolled = await page.evaluate(() => window.scrollY);
    const still = await transform();
    await drag(-160);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled + 60);
    expect(await transform()).toBe(still);
    expect(await zoom(page)).toBe(1);

    await page.getByRole("button", { name: "Přiblížit" }).click();
    await page.getByRole("button", { name: "Přiblížit" }).click();
    await expect.poll(() => zoom(page)).toBe(3.24);
    await map(page).scrollIntoViewIfNeeded();
    const zoomedAt = await page.evaluate(() => window.scrollY);
    const before = await transform();
    await drag(-80);
    await expect.poll(transform).not.toBe(before);
    expect(await page.evaluate(() => window.scrollY)).toBe(zoomedAt);
  });
});

test.describe("list, card and link (river-map spec)", () => {
  test("a row of the list opens the card, shows the mark and sets the address", async ({
    page,
  }) => {
    await openRivers(page);
    await openFromList(page, "Kácov");
    await expect(cardTitle(page)).toHaveText("Sázava");
    await expect(page.getByRole("article")).toContainText(
      "Zdroj: ČHMÚ, data bez záruky, neověřená",
    );
    await expect(page.getByRole("link", { name: "Aktuální stav na webu ČHMÚ" })).toHaveAttribute(
      "href",
      /^https:\/\/hydro\.chmi\.cz\//,
    );
    expect(new URL(page.url()).search).toBe("?vodocet=sazava-kacov");
    const mark = page.getByRole("button", { name: /^Sázava – Kácov: Běžný průtok/ });
    await expect(mark).toHaveAttribute("aria-pressed", "true");
    await expect(mark).toBeInViewport();
    await expect.poll(() => zoom(page)).toBeGreaterThanOrEqual(4);
    await expect(mark).toBeInViewport();
  });

  test("on a phone the card covers at most half of the screen and the mark stays visible", async ({
    page,
  }) => {
    test.skip(!isPhone(page), "phone layout only");
    await openRivers(page);
    await openFromList(page, "Kácov");
    await expect(cardTitle(page)).toBeVisible();
    const screen = page.viewportSize()!;
    const sheet = (await page.locator(".side-panel").boundingBox())!;
    expect(sheet.height).toBeLessThanOrEqual(screen.height / 2 + 1);
    expect(Math.round(sheet.y + sheet.height)).toBe(screen.height);
    const mark = (await page.getByRole("button", { name: /^Sázava – Kácov/ }).boundingBox())!;
    expect(mark.y).toBeGreaterThanOrEqual(0);
    expect(mark.y + mark.height).toBeLessThanOrEqual(sheet.y);
  });

  test("on a phone a link with ?vodocet= shows the mark above the card", async ({ page }) => {
    test.skip(!isPhone(page), "phone layout only");
    await openRivers(page, "/reky/?vodocet=sazava-kacov");
    await expect(cardTitle(page)).toHaveText("Sázava");
    await expect
      .poll(async () => {
        const sheet = (await page.locator(".side-panel").boundingBox())!;
        const mark = (await page.getByRole("button", { name: /^Sázava – Kácov/ }).boundingBox())!;
        return mark.y >= 0 && mark.y + mark.height <= sheet.y;
      })
      .toBe(true);
  });

  test("a link with ?vodocet= opens that gauge's card", async ({ page }) => {
    await openRivers(page, "/reky/?vodocet=vltava-vyssi-brod");
    await expect(cardTitle(page)).toHaveText("Vltava");
    await expect(page.getByRole("article")).toContainText("Vyšší Brod");
    await expect(page.getByRole("article")).toContainText("Neříká, jestli je řeka sjízdná.");
    await expect(page.getByRole("button", { name: /^Vltava – Vyšší Brod/ })).toBeInViewport();
  });

  test("an unknown gauge is ignored and leaves the address clean", async ({ page }) => {
    await openRivers(page, "/reky/?vodocet=neexistuje");
    await expect(cardTitle(page)).toHaveCount(0);
    expect(new URL(page.url()).search).toBe("");
  });

  test("the back button leaves the page instead of stepping through gauges", async ({ page }) => {
    await page.goto("/");
    await openRivers(page);
    await openFromList(page, "Kácov");
    await expect(cardTitle(page)).toHaveText("Sázava");
    await page.getByRole("button", { name: "← Zpět na seznam" }).click();
    await openFromList(page, "Vyšší Brod");
    await expect(cardTitle(page)).toHaveText("Vltava");
    await page.goBack();
    await expect(page).toHaveURL(/:4173\/$/);
  });
});

test.describe("accessibility and layout (river-map spec)", () => {
  const axe = (page: Page) => new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]);

  test("no violations on the river page", async ({ page }) => {
    await openRivers(page);
    const { violations } = await axe(page).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.length}× ${v.help}`)).toEqual([]);
  });

  test("no violations with a card open", async ({ page }) => {
    await openRivers(page, "/reky/?vodocet=sazava-kacov");
    await expect(cardTitle(page)).toHaveText("Sázava");
    const { violations } = await axe(page).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.length}× ${v.help}`)).toEqual([]);
  });

  for (const width of [320, 375, 1440]) {
    test(`nothing overflows a screen ${width} px wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      for (const address of ["/reky/", "/reky/?vodocet=sazava-kacov", "/"]) {
        await page.goto(address);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.waitForTimeout(300);
        expect(
          await page.evaluate(() => document.scrollingElement!.scrollWidth),
          `${address} at ${width} px`,
        ).toBe(width);
      }
    });
  }

  test("the basin menu shows its whole text beside the arrow", async ({ page }) => {
    await openRivers(page);
    const menu = page.getByRole("combobox", { name: "Povodí" });
    for (const label of await menu.locator("option").allTextContents()) {
      await menu.selectOption({ label });
      const { text, room } = await menu.evaluate((select: HTMLSelectElement) => {
        const style = getComputedStyle(select);
        const pen = document.createElement("canvas").getContext("2d")!;
        pen.font = style.font;
        return {
          text: pen.measureText(select.selectedOptions[0]!.text).width,
          room: select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        };
      });
      expect(room, label).toBeGreaterThanOrEqual(text);
    }
    // The arrow is the page's own, in the right padding, so no browser draws it over the text.
    expect(await menu.evaluate((s) => getComputedStyle(s).appearance)).toBe("none");
    expect(
      await menu.evaluate((s) => parseFloat(getComputedStyle(s).paddingRight)),
    ).toBeGreaterThanOrEqual(28);
  });

  test("controls are at least 44 px on a phone", async ({ page }) => {
    test.skip(!isPhone(page), "phone layout only");
    await openRivers(page);
    for (const control of [
      page.getByRole("button", { name: "Přiblížit" }),
      page.getByRole("button", { name: "Oddálit" }),
      page.getByRole("button", { name: "Celá ČR" }),
      page.getByRole("combobox", { name: "Povodí" }),
      page.getByRole("searchbox", { name: "Hledat řeku nebo stanici" }),
      page.locator(".gauge-row").first(),
      page.locator(".chip").first(),
    ]) {
      const box = (await control.boundingBox())!;
      expect(
        box.height,
        await control.evaluate((e) => e.outerHTML.slice(0, 80)),
      ).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe("what each page loads (river-map spec, Switch between the maps)", () => {
  test("the reservoir page loads neither the river data nor the river script", async ({ page }) => {
    const requested: string[] = [];
    page.on("request", (r) => requested.push(new URL(r.url()).pathname));
    await page.goto("/");
    await expect(page.locator(".resbtn").first()).toBeVisible();
    await page.waitForTimeout(800);
    expect(requested.filter((path) => /rivers|reky/.test(path))).toEqual([]);
    expect(await page.content()).not.toContain("/assets/reky-");
  });

  test("the river page asks only the site itself", async ({ page }) => {
    const foreign: string[] = [];
    page.on("request", (r) => {
      if (!r.url().startsWith("http://localhost:4173") && !r.url().startsWith("data:"))
        foreign.push(r.url());
    });
    await openRivers(page);
    await openFromList(page, "Kácov");
    await page.waitForTimeout(1200);
    expect(foreign).toEqual([]);
  });

  test("one visit to /reky/ is counted, whichever gauges are opened", async ({ page }) => {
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
      await route.fulfill({ status: 204 });
    });
    await page.goto("https://stavvody.cz/reky/?vodocet=sazava-kacov");
    await expect(cardTitle(page)).toHaveText("Sázava");
    await page.getByRole("button", { name: "← Zpět na seznam" }).click();
    await openFromList(page, "Vyšší Brod");
    await expect(cardTitle(page)).toHaveText("Vltava");
    await page.clock.runFor(4000);
    await expect.poll(() => counted.length).toBe(1);
    expect(new URL(counted[0]!).searchParams.get("p")).toBe("/reky/");
    expect(await page.context().cookies()).toEqual([]);
  });
});
