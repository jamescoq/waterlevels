# Design: fill history on the station card

## Context

The `data` branch holds a snapshot per day since 23 November 2026. On 28 December 2026 that is 33 snapshots in 36 days: 33 readings for Povodí Vltavy, Labe and Odry, 26 for Povodí Moravy, 11 for Povodí Ohře (from 15 December). 109 of the 117 stations have at least one usable fill. The launch design planned this feature as v1.1 (launch-reservoir-map-v1, Decision 8).

## Approaches

1. **A history file per station, loaded when its card opens (chosen).** The first page load does not grow, and a visitor downloads only what they look at. Cost: one small request per opened card.
2. **History inside `latest.json`.** No extra request, but `latest.json` is embedded in every prerendered page, so all 118 pages would grow every day.
3. **The browser reads snapshots from the `data` branch.** No build change, but about 100 KB per day of history for every visitor.

## Decisions

### 1. Fixed 0–100 % axis

The owner chose it over an axis fitted to each reservoir. Reservoirs can be compared and small changes do not look dramatic. A reservoir that moved by two points, such as Orlík, is a nearly flat line, which is what happened. A published value over 100 % is drawn at 100 % and read out as published, like the card's percentage.

### 2. One point per measured day, as published

A point belongs to the Prague date of its measurement (`volumesMeasuredAt`), not of the scrape, so a portal that repeats an old reading adds no point. When two snapshots hold the same day, the later one wins. Published jumps stay in: Povodí Moravy reported Ludkovice at 48 %, 100 % and 37 % on 23–25 November together with a matching 3 m level change, and the site cannot tell an error from an event.

### 3. Every station gets a file, some of them empty

A station without a storage zone or with a zone of zero height gets a file with no points, and the card then shows no chart. The browser never asks for a missing file. The card does not ask at all for "Jen hladina" stations, whose note already explains why there is no fill.

### 4. Drawn without a chart library

One line needs an SVG path and a few positioned elements. The SVG stretches to the card's width with non-scaling strokes; labels and dots are HTML, so they do not distort. The interactive area is a `role="slider"` over the measured days: it gives arrow keys and a spoken value ("15. 12. 2026: 23,9 %").

### 5. The line's colour does not follow the status

Status colours describe today. A line coloured by today's status would say that about the past too, so the line uses the cut-through's water colour.

## Risks

- The chart's space is reserved while the file loads. For the few stations that never had a fill and are "Bez dat", it closes again.
- Balancing reservoirs (Lipno 2, Vrané) move by tens of percent within a day. With one reading a day their line is a saw. It is left as is.
- After years of data, `pnpm derive` reads all snapshots (about 35 MB a year). That is seconds; a cache can come when it is not.
