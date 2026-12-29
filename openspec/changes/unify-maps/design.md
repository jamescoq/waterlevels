# Design: one layout for both maps

## Decisions

1. **Shared modules in `src/web/map/`, not one page component.** Zoom (`useMapZoom`), drawing (`MapLayers`), controls (`MapTools`), counts (`FilterChips`), list tools (`ListTools`, `useListFilter`) and the card's behaviour (`useCard`) are shared. Circles sized by volume and marks that compete for space stay separate: they answer different questions. Alternative: one generic map with options for both; rejected, because most of its code would be the options.
2. **Circles while zooming.** `latest.json` carries each station's true place besides the laid-out one. The push that keeps neighbours apart stays a few pixels while the map grows, so circles come close to their true places; circles grow with zoom^0.3 (1.9× at 8×), so close neighbours separate. Alternative: a layout per zoom level; rejected as heavier and jumpy.
3. **A reservoir belongs to the Povodí that manages it.** The menu, the list's groups and the faint circles follow `station.basin`. Nine dams lie outside the outline of the river whose Povodí manages them (for example Fláje and Přísečnice); they stay bright, and the zoom covers them. The methodology says so.
4. **Filter and basin are independent.** A count filters by state on the map and in the list. A basin moves the map, narrows the list and dims the rest of the map; it does not change the counts above the map, which stay national like the headline.
5. **Moving the map from the list.** A reservoir already in view leaves the map alone; one outside comes to the middle at the current zoom. A gauge moves the map to 4× or closer as before, because its mark may be hidden at a wider view.
6. **"← Zpět na seznam" on a reservoir's page is a link to `/`.** Without JavaScript it leads to the full list. With it, the card closes in place.
7. **Speed.** The glow under the border and the rivers is a blur over the whole map, so it is drawn only at 1×. The map's frame ratio comes from the stylesheet, so nothing shifts when the script starts. The schemas' library (zod) no longer reaches the browser: the few addresses and names the pages need moved to modules without schemas, and a test keeps it so. The script of the reservoir pages got smaller although it now zooms.

## Risks

- Visitors used to the tabs look for them → the list is the first view, and the way back is a labelled button at the top of the card.
- The basin's outline and the Povodí's reservoirs do not match exactly → decision 3 and the methodology.
