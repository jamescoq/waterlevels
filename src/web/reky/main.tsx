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
import "../styles.css";
import "./reky.css";
import { render } from "preact";
import { readEmbeddedRivers } from "./data.ts";
import { resolveGauge } from "./location.ts";
import { RiverApp } from "./RiverApp.tsx";
import { countThisVisit } from "../visits.ts";

// The built page carries the day's data and its HTML is already rendered from it; rendering
// from the same data reuses that markup.
const initial = readEmbeddedRivers();
const selected = initial
  ? resolveGauge(
      initial.gauges.map((g) => g.slug),
      location,
      (url) => history.replaceState(null, "", url),
    )
  : null;

render(<RiverApp initial={initial} initialSelected={selected} />, document.getElementById("app")!);
// One visit to "/reky/", whichever gauge the address names (visit-statistics spec).
countThisVisit();
