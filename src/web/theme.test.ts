// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startTheme, THEME_COLOR, themeHead } from "./theme.ts";

let deviceLight: boolean;
let deviceChanged: () => void;
/** The listeners of the started pages, taken off after each test. */
let stop: AbortController;

const theme = () => document.documentElement.dataset.theme;
const barColour = () => document.querySelector('meta[name="theme-color"]')!.getAttribute("content");
const press = () => document.querySelector<HTMLElement>(".theme-toggle span")!.click();

beforeEach(() => {
  deviceLight = false;
  stop = new AbortController();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  document.head.innerHTML = '<meta name="theme-color" content="">';
  document.body.innerHTML = '<button class="theme-toggle"><span>Režim</span></button><p>jinde</p>';
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return deviceLight;
    },
    addEventListener: (_: string, listener: () => void) => (deviceChanged = listener),
  }));
  for (const target of [window, document]) {
    const add = target.addEventListener.bind(target) as typeof target.addEventListener;
    vi.spyOn(target, "addEventListener").mockImplementation(
      (type: string, listener: EventListenerOrEventListenerObject | null) =>
        add(type, listener as EventListener, { signal: stop.signal }),
    );
  }
});
afterEach(() => {
  stop.abort();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("light and dark mode", () => {
  it("follows the device on the first visit", () => {
    startTheme(THEME_COLOR);
    expect(theme()).toBe("dark");
    expect(barColour()).toBe(THEME_COLOR.dark);

    deviceLight = true;
    deviceChanged();
    expect(theme()).toBe("light");
    expect(barColour()).toBe(THEME_COLOR.light);
    expect(localStorage.length).toBe(0);
  });

  it("remembers a choice that differs from the device", () => {
    startTheme(THEME_COLOR);
    press();
    expect(theme()).toBe("light");
    expect(localStorage.getItem("theme")).toBe("light");

    delete document.documentElement.dataset.theme;
    startTheme(THEME_COLOR);
    expect(theme()).toBe("light");
    // The device changing by itself does not undo the visitor's choice.
    deviceChanged();
    expect(theme()).toBe("light");
  });

  it("forgets the choice once it is what the device has", () => {
    startTheme(THEME_COLOR);
    press();
    press();
    expect(theme()).toBe("dark");
    expect(localStorage.length).toBe(0);
  });

  it("ignores clicks elsewhere and a stored value it does not know", () => {
    localStorage.setItem("theme", "sepia");
    startTheme(THEME_COLOR);
    document.querySelector("p")!.click();
    expect(theme()).toBe("dark");
  });

  it("takes over a choice made in another tab", () => {
    startTheme(THEME_COLOR);
    localStorage.setItem("theme", "light");
    window.dispatchEvent(Object.assign(new Event("storage"), { key: "theme" }));
    expect(theme()).toBe("light");
  });

  it("still switches where the browser refuses storage", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("refused");
      },
      setItem: () => {
        throw new Error("refused");
      },
      removeItem: () => {
        throw new Error("refused");
      },
    });
    startTheme(THEME_COLOR);
    expect(theme()).toBe("dark");
    press();
    expect(theme()).toBe("light");
  });

  it("is written into the page's head, so the first paint has the right colours", () => {
    const html = themeHead();
    expect(html).toContain('<meta name="theme-color" media="(prefers-color-scheme: light)"');
    const script = /<script>([\s\S]*)<\/script>/.exec(html)![1]!;
    deviceLight = true;
    new Function(script)();
    expect(theme()).toBe("light");
  });
});
