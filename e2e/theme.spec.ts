import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** The fixture's day, as in the other specs: older data would be "Bez dat". */
const NOW = new Date("2026-11-22T12:00:00+01:00");

const mode = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const LIGHT = "rgb(238, 243, 248)";
const DARK = "rgb(5, 11, 22)";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
});

test.describe("light and dark mode (light-mode spec)", () => {
  for (const [scheme, colour, relief] of [
    ["light", LIGHT, /hillshade-light-\d+\.webp$/],
    ["dark", DARK, /hillshade-\d+\.webp$/],
  ] as const) {
    test(`a device in the ${scheme} mode gets the ${scheme} site`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      const reliefs = new Set<string>();
      page.on("request", (r) => {
        if (r.url().includes("hillshade")) reliefs.add(r.url());
      });
      for (const path of ["/", "/reky/"]) {
        await page.goto(path);
        await expect(page.locator(".layers image")).toHaveAttribute("href", relief);
        expect(await mode(page)).toBe(scheme);
        expect(await background(page)).toBe(colour);
      }
      await page.waitForLoadState("networkidle");
      expect([...reliefs].every((url) => relief.test(url))).toBe(true);
      expect(await page.evaluate(() => localStorage.length)).toBe(0);
    });
  }

  test("the button changes the mode on every page and the choice is kept", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await page.getByRole("button", { name: "Světlý režim" }).click();
    expect(await background(page)).toBe(LIGHT);
    await expect(page.locator(".layers image")).toHaveAttribute("href", /hillshade-light/);

    for (const path of ["/reky/", "/metodika/", "/nadrz/orlik/", "/neexistuje/"]) {
      await page.goto(path);
      expect(await background(page), path).toBe(LIGHT);
      expect(
        await page.locator('meta[name="theme-color"]').first().getAttribute("content"),
        path,
      ).toBe("#eef3f8");
    }

    // The 404 page is neither map.
    await expect(page.locator(".map-switch [aria-current]")).toHaveCount(0);
    // From the 404 page back to the device's own mode: nothing stays in the device.
    await page.getByRole("button", { name: "Tmavý režim" }).click();
    expect(await background(page)).toBe(DARK);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  });

  test("the colours are right before the page's own script runs", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await page.evaluate(() => localStorage.setItem("theme", "light"));
    await page.route("**/assets/*.js", (route) => route.abort());
    await page.reload();
    expect(await background(page)).toBe(LIGHT);
    await expect(page.getByRole("button", { name: "Tmavý režim" })).toBeVisible();
  });

  for (const scheme of ["light", "dark"] as const) {
    for (const path of ["/", "/nadrz/orlik/", "/reky/?vodocet=sazava-kacov", "/metodika/"]) {
      test(`${path} has no accessibility violations in the ${scheme} mode`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path);
        if (path !== "/metodika/") await expect(page.locator(".layers image")).toBeAttached();
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze();
        expect(violations).toEqual([]);
      });
    }
  }
});

test.describe("browsers without color-mix() (iOS before 16.2, Chrome before 111)", () => {
  test("still fill the circles and mark the statuses", async ({ page }) => {
    await page.route("**/assets/*.css", async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replaceAll("color-mix(", "color-unknown(");
      await route.fulfill({ response, body });
    });
    await page.goto("/nadrz/orlik/");
    const fill = page.locator(".disc.selected .fill");
    await expect(fill).toHaveCSS("background-color", "rgb(210, 59, 59)");
    await expect(page.locator(".disc.selected")).not.toHaveCSS("box-shadow", "none");
    await expect(page.locator(".status-chip")).not.toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)",
    );
  });
});

test.describe("the button on a phone held sideways", () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test("is 44 px to touch", async ({ page }) => {
    await page.goto("/");
    const box = await page.locator(".theme-toggle").boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  });
});

test.describe("light and dark mode without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  for (const [scheme, colour] of [
    ["light", LIGHT],
    ["dark", DARK],
  ] as const) {
    test(`follows a ${scheme} device and shows no button`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/");
      await expect(page.locator("body")).toHaveCSS("background-color", colour);
      await expect(page.locator(".theme-toggle")).toBeHidden();
    });
  }
});

test.describe("strip with both maps (river-map spec, Switch between the maps)", () => {
  test("spans the page, is easy to touch and leads to the other map", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Mapy" });
    const width = (await page.locator(".site-header").boundingBox())!.width;
    expect((await nav.boundingBox())!.width).toBeCloseTo(width, 0);
    for (const link of await nav.getByRole("link").all()) {
      const box = (await link.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThan(width * 0.4);
    }
    await nav.getByRole("link", { name: "Řeky" }).click();
    await expect(page).toHaveURL(/\/reky\/$/);
  });

  test("fits every width", async ({ page }) => {
    for (const path of ["/", "/reky/", "/metodika/"]) {
      await page.goto(path);
      for (const width of [320, 375, 641, 700, 800, 901, 1100]) {
        await page.setViewportSize({ width, height: 800 });
        const wide = await page.evaluate(
          () =>
            [document.documentElement, ...document.querySelectorAll(".map-switch a")].filter(
              (e) => e.scrollWidth > e.clientWidth,
            ).length,
        );
        expect(wide, `${path} at ${width}`).toBe(0);
      }
    }
  });
});
