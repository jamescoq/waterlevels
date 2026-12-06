// Self-hosted fonts, Latin and Latin Extended only (design.md: Performance budget).
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-ext-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-ext-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-ext-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-ext-700.css";
import "@fontsource/outfit/latin-600.css";
import "@fontsource/outfit/latin-ext-600.css";
import "./styles.css";
import { render } from "preact";
import { App } from "./App.tsx";
import { readEmbeddedLatest, resolveLocation } from "./data.ts";
import { countThisVisit } from "./visits.ts";

// A built page carries the day's data and its HTML is already rendered from it; rendering from
// the same data reuses that markup instead of replacing it with the loading skeleton.
const initial = readEmbeddedLatest();
const selected = initial
  ? resolveLocation(
      initial.stations.map((s) => s.id),
      location,
      (url) => history.replaceState(null, "", url),
    )
  : null;

render(<App initial={initial} initialSelectedId={selected} />, document.getElementById("app")!);
countThisVisit();
