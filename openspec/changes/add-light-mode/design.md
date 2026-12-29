# Design: a light mode and a prominent switch between the maps

## Decisions

1. **Colours are tokens with two values.** `styles.css` writes each as `light-dark(light, dark)`; a test refuses a colour written anywhere else and checks contrast in both modes. The build turns `light-dark()` into variables for browsers from before 2024. Browsers without `color-mix()` (iOS before 16.2) get full colours without the glow. Alternative: a second block of tokens under `[data-theme="light"]`; rejected, because without JavaScript the same block would be needed again for the device's setting.
2. **One small script in every page's head.** `theme.ts` sets `data-theme` before the first paint, so a page never flashes in the other mode, and handles the button by delegation, so it also works on the methodology and 404 pages, which have no app.
3. **Only a choice against the device is stored** (`localStorage`, key `theme`). Going back to the device's mode removes it, and the site follows the device again. It is set by the visitor for a function they asked for and is sent nowhere, so no consent banner is needed.
4. **Two shades of a status colour.** Amber and grey that work as a mark on white are too pale for text, so each status has a colour for its mark and one for its text. River states stay without red and green.
5. **The relief is drawn twice**, from the same elevation data with a light palette (75 and 18 KB). The home page preloads the one of the device's mode; a visitor who chose the other mode loads both once.
6. **The numbers in the strip are constants**, checked against the registry by a test: each page has only its own map's data.

## Risks

- Visitors on a light device see a different site than before → the button is in the header of every page.
- The registry changes and the strip's numbers do not → the test fails.
