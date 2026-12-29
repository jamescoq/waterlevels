# Spec Delta

## Purpose

What the reservoir map and the river map have in common, so a visitor who knows one of them can use the other.

## ADDED Requirements

### Requirement: Same order of the page
Both pages SHALL show, in this order: an eyebrow line, a headline of the same size and place with its numbers in the accent colour, one paragraph, the counts, the map with its controls above and its legend below, and beside the map (under it on narrow screens) a panel with the list or a card.

#### Scenario: Switching between the maps
- **WHEN** a visitor on the reservoir page activates "Řeky"
- **THEN** the river page's headline has the same font size and stands at the same height

### Requirement: Counts that filter
Above the map each page SHALL show one button per state with the number of stations in it. Activating one SHALL narrow the map and the list to that state; activating it again SHALL remove the filter; only one can be active. The counts SHALL stay those of the whole country. The river page SHALL show "povodňový stupeň" and "bez aktuálních dat" only when their count is not zero. "Mimo hodnocení" SHALL cover the reservoirs in "Bez dat", "Plánované snížení" and "Jen hladina". A selected station SHALL stay on the map when the filter leaves it out.

#### Scenario: Filter reservoirs
- **WHEN** a visitor activates "10 nízká zásoba"
- **THEN** the map shows those 10 circles and the list those 10 reservoirs

#### Scenario: No flood
- **WHEN** no gauge is at a flood stage
- **THEN** no button counts "povodňový stupeň", and the legend still explains the mark

### Requirement: Legend explains only
The legend under the map SHALL give each state's mark, name and a few words of explanation, without counts and without buttons.

#### Scenario: Legend of the river map
- **WHEN** a visitor reads the legend
- **THEN** it lists "Vysoký průtok", "Běžný průtok", "Nízký průtok", "Bez srovnání", "Bez aktuálních dat" and "Povodňový stupeň" in this order

### Requirement: Zoom and pan
Both maps SHALL zoom from the whole country (1×) to 8× by mouse wheel, pinch, double click or double tap, the buttons "Přiblížit" and "Oddálit", the button "Celá ČR", and a menu that moves to "Povodí Vltavy", "Povodí Labe", "Povodí Ohře", "Povodí Moravy" or "Povodí Odry" and back to "Všechna povodí". A wheel that zooms the map MUST NOT scroll the page when the zoom reaches 1× or 8×, until the pointer leaves the map; at 1× a wheel turned down that did not follow a zoom scrolls the page. Panning MUST stop at the edge of the country's frame. On a phone at 1×, one finger SHALL scroll the page and two fingers zoom; once zoomed in, one finger pans the map. With reduced motion set, the map SHALL jump instead of animating. Names and the marks of gauges SHALL keep their size on screen at every zoom; circles of reservoirs follow the station-map spec.

#### Scenario: Zoom to a basin
- **WHEN** a visitor chooses "Povodí Odry" in the menu
- **THEN** the map moves so that all stations of that basin are in view

#### Scenario: Wheel at the end of the zoom
- **WHEN** a visitor keeps turning the wheel over the map after it has reached 8×, or 1× on the way back
- **THEN** neither the map nor the page moves

#### Scenario: Phone at 1×
- **WHEN** a visitor drags one finger down over the map on a phone before zooming
- **THEN** the page scrolls and the map does not move

#### Scenario: Limit
- **WHEN** the map is at 8×
- **THEN** "Přiblížit" is disabled and further wheel or pinch input does not zoom

### Requirement: Chosen basin
The basin chosen in the menu SHALL be outlined and lightly filled on the map, the rest of the map SHALL step back, and the stations outside it SHALL be drawn faintly and without a name, while they can still be selected. The list SHALL show only the stations of that basin. "Všechna povodí" and "Celá ČR" SHALL remove the highlight, show the whole country and list all stations again. A reservoir SHALL belong to the Povodí that manages it, also where it lies outside that river's outline. The outlines come from ČHMÚ's watersheds (CC BY 4.0) and SHALL be loaded only once a basin is chosen.

#### Scenario: Reservoirs of the Ohře
- **WHEN** a visitor chooses "Povodí Ohře" on the reservoir map
- **THEN** the map moves so that all its reservoirs with a known place are in view, Fláje and Přísečnice among them, and the list holds only the group "Povodí Ohře"

#### Scenario: Gauges of the Ohře
- **WHEN** a visitor chooses "Povodí Ohře" on the river map
- **THEN** the gauges outside it are faint, the list holds only its gauges, and the menu reads "Povodí Ohře"

### Requirement: List tools
Above the list both pages SHALL offer a search field ("Hledat nádrž nebo řeku", "Hledat řeku nebo stanici") that ignores case and diacritics, a checkbox ("Jen nádrže ve výřezu mapy", "Jen stanice ve výřezu mapy") that narrows the list to the map's view, and the number of rows ("117 nádrží", "9 stanic"). When nothing is left, the list SHALL say "Nic neodpovídá. Zkuste jiný název nebo zrušte filtr."

#### Scenario: Search without diacritics
- **WHEN** a visitor types "orlik" on the reservoir page
- **THEN** the list shows VD Orlík and the count "1 nádrž"

#### Scenario: Map's view
- **WHEN** the checkbox is on and the visitor zooms in
- **THEN** the list follows the map's view

### Requirement: Card in place of the list
Selecting a station on the map or in the list SHALL open its card in place of the list. "← Zpět na seznam" and the Escape key SHALL close it and return to the list with its search, filter, basin, rows and place unchanged. Keyboard focus SHALL move to the card's title when it was opened from the list, and to the panel when it closes. On a phone the card SHALL be a sheet over at most the lower half of the screen, with the selected station visible on the map above it.

#### Scenario: Back to the list
- **WHEN** a visitor who searched "orl" opens VD Orlík and activates "← Zpět na seznam"
- **THEN** the list is shown, still narrowed by "orl"

#### Scenario: Phone
- **WHEN** a visitor on a phone taps a circle
- **THEN** the card covers at most half of the screen and the circle is visible above it

### Requirement: Works without JavaScript
Without JavaScript both pages SHALL show the full list and the counts as plain text and hide the controls that cannot work, and "← Zpět na seznam" on a reservoir's page SHALL lead to the home page.

#### Scenario: Reservoir's page
- **WHEN** a visitor without JavaScript activates "← Zpět na seznam" on the page of VD Orlík
- **THEN** the home page opens with all reservoirs listed

### Requirement: Reservoir page stays light
The reservoir pages SHALL load the basins' outlines and the finer rivers only when they are needed, and the script of either page MUST NOT contain the library that checks the data files.

#### Scenario: First view
- **WHEN** the home page loads and the visitor does not zoom or choose a basin
- **THEN** neither the finer rivers nor the outlines are requested
