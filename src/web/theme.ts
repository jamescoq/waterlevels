/**
 * Light and dark mode (light-mode spec). Colours are tokens with two values in styles.css; the
 * attribute `data-theme` on <html> says which one holds. The site follows the device until the
 * visitor chooses otherwise.
 */
export type Theme = "light" | "dark";

/** Colour of the browser's own bar: --bg-page of each mode. */
export const THEME_COLOR: Record<Theme, string> = { light: "#eef3f8", dark: "#050b16" };

/**
 * Sets the mode and keeps it. Runs as a plain script in every page's head (`themeHead`), before
 * anything is painted and also on the pages without the app, so it MUST NOT use anything from
 * outside its own body.
 */
export function startTheme(colors: Record<Theme, string>): void {
  const root = document.documentElement;
  const light = matchMedia("(prefers-color-scheme: light)");
  const device = (): Theme => (light.matches ? "light" : "dark");
  const chosen = (): Theme | null => {
    try {
      const value = localStorage.getItem("theme");
      return value === "light" || value === "dark" ? value : null;
    } catch {
      return null;
    }
  };
  const apply = (theme: Theme = chosen() ?? device()) => {
    root.dataset.theme = theme;
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute("content", colors[theme]));
  };

  apply();
  light.addEventListener("change", () => apply());
  // A choice made in another tab, or on the page the visitor returns from with "back".
  addEventListener("storage", () => apply());
  addEventListener("pageshow", (event) => {
    if (event.persisted) apply();
  });
  document.addEventListener("click", (event) => {
    if (!(event.target as Element).closest(".theme-toggle")) return;
    const next: Theme = root.dataset.theme === "light" ? "dark" : "light";
    try {
      // Only a choice against the device is kept; going back to the device's mode forgets it.
      if (next === device()) localStorage.removeItem("theme");
      else localStorage.setItem("theme", next);
    } catch {
      // Without storage the choice holds until the page is left.
    }
    apply(next);
  });
}

/** What vite.config.ts writes into every page's head in place of `<!-- theme -->`. */
export function themeHead(): string {
  const bar = (theme: Theme) =>
    `<meta name="theme-color" media="(prefers-color-scheme: ${theme})" content="${THEME_COLOR[theme]}" />`;
  return `${bar("light")}${bar("dark")}<script>(${startTheme.toString()})(${JSON.stringify(THEME_COLOR)})</script>`;
}
