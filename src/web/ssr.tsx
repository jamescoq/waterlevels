/**
 * Server-side rendering for the prerender step (search-visibility spec, "Readable without
 * JavaScript"). Runs in Node at build time; the App's browser-only code (fetch, location,
 * history) only runs in effects and event handlers, which renderToString never calls.
 */
import { renderToString } from "preact-render-to-string";
import { App } from "./App.tsx";
import { Footer } from "./components/Footer.tsx";
import { Header } from "./components/Header.tsx";
import { RiverApp } from "./reky/RiverApp.tsx";
import type { Rivers } from "../shared/rivers.ts";
import type { Latest } from "../shared/latest.ts";

/** The page as the browser's first render would show it at `now`, with `selectedId` open. */
export function renderAppHtml(latest: Latest, selectedId: string | null, now: Date): string {
  return renderToString(<App initial={latest} initialSelectedId={selectedId} now={() => now} />);
}

/** The river page as the browser's first render would show it at `now`: no gauge selected. */
export function renderRiverHtml(rivers: Rivers, now: Date): string {
  return renderToString(<RiverApp initial={rivers} now={() => now} />);
}

/** The 404 page: header, a short message and the way back to the map. */
export function renderNotFoundHtml(): string {
  return renderToString(
    <div class="page">
      <Header page={null} lastSuccessfulFetch={null} />
      <main class="not-found">
        <h1>Stránka nenalezena</h1>
        <p>
          Tato adresa na webu Stav nádrží neexistuje. Nádrž mohla změnit adresu nebo už ji Povodí
          nesleduje.
        </p>
        <p>
          <a href="/">Zpět na mapu nádrží</a>
        </p>
      </main>
      <Footer />
    </div>,
  );
}
