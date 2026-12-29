# Spec Delta

## Purpose

Shows on a zoomable map of the country how much water the rivers carried at the last daily measurement, so a paddler can see at a glance where there is more or less water than usual and look closer at one area.

## ADDED Requirements

### Requirement: Switch between the maps
The header of the reservoir pages and of the river page SHALL carry a switch with two links, "Nádrže" to https://stavvody.cz/ and "Řeky" to https://stavvody.cz/reky/, with the current one marked. The river page's wordmark and title SHALL say "Stav řek". The reservoir pages MUST NOT load the river page's script or data.

#### Scenario: From reservoirs to rivers
- **WHEN** a visitor on the home page activates "Řeky"
- **THEN** https://stavvody.cz/reky/ opens with "Řeky" marked as the current page

#### Scenario: Reservoir page stays light
- **WHEN** a visitor loads the home page
- **THEN** the browser requests neither the river script nor `rivers.json`

### Requirement: Headline and notes
Above the map the river page SHALL show a headline naming the most common of the three rated states and its count among the compared gauges, for example "Hodně vody teče na 211 z 450 porovnaných stanic"; when two states are equally common, the order is Hodně, Běžně, Málo. Under it SHALL stand "Mapa porovnává průtok s tím, co stanicí běžně teče během roku. Neříká, jestli je řeka sjízdná." and the once-a-day sentence of the data-transparency spec. When no gauge is rated, the headline SHALL be "Aktuální data o řekách nejsou k dispozici".

#### Scenario: Counts
- **WHEN** 80 gauges are "Málo vody", 159 "Běžně vody" and 211 "Hodně vody"
- **THEN** the headline is "Hodně vody teče na 211 z 450 porovnaných stanic"

#### Scenario: Collection has failed for days
- **WHEN** every gauge is "Bez aktuálních dat"
- **THEN** the headline is "Aktuální data o řekách nejsou k dispozici"

### Requirement: Marks by state
Each gauge on the map SHALL be a circle of one size for all gauges, filled like a glass: "Málo vody" amber and nearly empty, "Běžně vody" light blue and half full, "Hodně vody" strong blue and full, "Bez srovnání" grey with a waterline, "Bez aktuálních dat" grey with a dashed outline. A gauge at a flood stage SHALL carry a violet ring. No state may be green or red, and a gauge on a paddling river MUST look like any other. Each mark's name for assistive technology SHALL be "{river} – {gauge}: {state}". A legend under the map SHALL show each state's mark, name, count and a few words of explanation, for example "Hodně vody 211, jako v nejvodnější čtvrtině roku".

#### Scenario: Greyscale
- **WHEN** the map is viewed in greyscale
- **THEN** the five states still differ by how full the circle is and by its outline

#### Scenario: Flood stage
- **WHEN** a gauge carries the 1st flood stage
- **THEN** its mark has the ring, and the legend shows "Povodňový stupeň" with "podle ČHMÚ" and the count

### Requirement: Zoom and pan
The map SHALL zoom from the whole country (1×) to 8× by mouse wheel, pinch, double click or double tap, the buttons "Přiblížit" and "Oddálit", the button "Celá ČR", and a menu that moves to "Povodí Vltavy", "Povodí Labe", "Povodí Ohře", "Povodí Moravy" or "Povodí Odry" and back to "Všechna povodí". A wheel that zooms the map MUST NOT scroll the page when the zoom reaches 1× or 8×, until the pointer leaves the map; at 1× a wheel turned down that did not follow a zoom scrolls the page. Panning MUST stop at the edge of the country's frame. On a phone at 1×, one finger SHALL scroll the page and two fingers zoom; once zoomed in, one finger pans the map. With reduced motion set, the map SHALL jump instead of animating. Marks and names SHALL keep their size on screen at every zoom.

#### Scenario: Zoom to a basin
- **WHEN** a visitor chooses "Povodí Odry" in the menu
- **THEN** the map moves so that all gauges of that area are in view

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
The basin chosen in the menu SHALL be outlined and lightly filled on the map, the rest of the map SHALL step back, and the gauges outside it SHALL be drawn faintly and without a name, while they can still be selected. The menu SHALL keep showing the chosen basin in full. "Všechna povodí" and "Celá ČR" SHALL remove the highlight and show the whole country. Choosing a gauge of another basin in the list SHALL remove the highlight. The outlines come from ČHMÚ's watersheds (CC BY 4.0) joined by the rule that gives each gauge its area, and SHALL be loaded only once a basin is chosen.

#### Scenario: Highlight
- **WHEN** a visitor chooses "Povodí Ohře"
- **THEN** the map moves there, the basin of the Ohře is outlined, the gauges outside it are faint, and the menu reads "Povodí Ohře"

#### Scenario: Gauge elsewhere
- **WHEN** "Povodí Vltavy" is chosen and the visitor picks a gauge on the Opava in the list
- **THEN** the map moves to that gauge without a highlight, and the menu reads "Všechna povodí"

### Requirement: Which gauges are shown
Marks MUST NOT overlap. When not all gauges fit, they SHALL be shown in this order: first one gauge of every paddling river, then the other gauges on paddling rivers, then all other gauges; within each step, the gauge with the larger mean yearly flow first and gauges without one last. A gauge once shown SHALL stay shown when the visitor zooms in or pans. The selected gauge SHALL be shown at every zoom. With a state filter on, only the matching gauges compete for space. The map SHALL say how many are shown: "Zobrazeno 26 z 547 stanic ve výřezu, přibližte pro další", at 8× "…, ostatní jsou v seznamu", "Stanic ve výřezu: 12" when all are shown, and "Ve výřezu žádná taková stanice není" when none matches.

#### Scenario: Whole country on a phone
- **WHEN** the river page opens on a 375 px wide screen
- **THEN** no two marks are closer than 26 px centre to centre

#### Scenario: Paddling river first
- **WHEN** two gauges would overlap at 1×, one on a river of the paddling list and one with a larger flow on a river outside it
- **THEN** the gauge on the paddling river is shown

#### Scenario: Zooming in
- **WHEN** a visitor zooms from 1× to 4× over the Šumava
- **THEN** every mark shown before is still shown, and more have appeared

#### Scenario: Gauge that never fits
- **WHEN** a gauge is hidden even at 8× and the visitor selects it in the list
- **THEN** the map moves to it and shows its mark and name

### Requirement: Detail on zoom
From 2× the map SHALL draw finer river lines and the smaller rivers that have gauges, loaded only then, from a file of at most 200 KB gzipped. Next to marks the map SHALL name the river at wide views and the gauge from 3×, and SHALL name the selected gauge as "{river} · {gauge}"; a name is left out when it would touch a mark or another name.

#### Scenario: First view
- **WHEN** the river page loads and the visitor does not zoom
- **THEN** the detail file is not requested

#### Scenario: Zoomed in
- **WHEN** the visitor zooms to 4×
- **THEN** the smaller gauged rivers are drawn, and gauge names stand next to their marks without overlapping

### Requirement: List, search and filter
Beside the map (under it on narrow screens) the page SHALL list all gauges, sorted by river name in Czech order and then by mean flow, each row with its mark, river, gauge name, state and flow in m³/s, or level in cm when there is no flow. The list SHALL show 60 rows at first and offer "Zobrazit další". A search field "Hledat řeku nebo stanici" SHALL narrow the list by river or gauge name, ignoring case and diacritics, and say how many match ("9 stanic") or "Nic neodpovídá. Zkuste jiný název nebo zrušte filtr." A checkbox "Jen stanice ve výřezu mapy" SHALL narrow it to the gauges in the map's view. The legend's entries, each with its count, SHALL work as a filter for one state or for "Povodňový stupeň", applied to both map and list; activating the active entry again removes it.

#### Scenario: Search without diacritics
- **WHEN** a visitor types "sazava"
- **THEN** the list shows the gauges of the Sázava and of rivers whose name contains it, such as Moravská Sázava, with their count

#### Scenario: Filter
- **WHEN** a visitor activates "Hodně vody" in the legend
- **THEN** the map and the list show only gauges with that state, and the map's count speaks only of them

#### Scenario: Select from the list
- **WHEN** a visitor activates a row
- **THEN** the map moves to that gauge at 4× or closer and its card opens

### Requirement: Gauge card
Selecting a gauge on the map or in the list SHALL open its card in place of the list: the river as its title, the gauge's name and area ("Kácov · povodí Vltavy"), the state in words with its mark, the sentence and scale of the river-status spec, any flood stage and affected note, then the flow, the level, the change of each, and "Měřeno" with the time, the source line and link of the data-transparency spec, and "Neříká, jestli je řeka sjízdná." "← Zpět na seznam" and the Escape key SHALL close it. On a phone the card SHALL open as a sheet over at most the lower half of the screen, with the selected gauge still visible on the map. Screen readers SHALL be told only the gauge's river, name and state when the selection changes.

#### Scenario: Card of a rated gauge
- **WHEN** a visitor selects Sázava – Kácov while it is "Běžně vody"
- **THEN** the card shows "Sázava", "Kácov · povodí Vltavy", "Běžně vody", the days sentence, the scale, flow, level, both changes and the measurement time

#### Scenario: Phone
- **WHEN** a visitor on a 375 px wide screen taps a mark
- **THEN** the card covers at most half of the screen and the mark is visible above it

### Requirement: Link to a gauge
The address SHALL follow the selection as https://stavvody.cz/reky/?vodocet={slug}, the slug built from the river and gauge names without diacritics ("sazava-kacov"), and the card SHALL offer "Odkaz na tuto stanici", which copies it. Opening such an address SHALL show the river page with that gauge selected, in view and its card open. An unknown slug SHALL open the page with nothing selected and no error. Selecting gauges MUST NOT add entries to the browser's history. The parameter `stanice` keeps its meaning for reservoirs.

#### Scenario: Open a shared link
- **WHEN** a visitor opens https://stavvody.cz/reky/?vodocet=sazava-kacov
- **THEN** the map shows Sázava – Kácov selected and its card is open

#### Scenario: Unknown gauge
- **WHEN** a visitor opens https://stavvody.cz/reky/?vodocet=neexistuje
- **THEN** the river page loads with no gauge selected and the parameter is removed from the address

#### Scenario: Back button
- **WHEN** a visitor selects five gauges one after another and presses the browser's back button
- **THEN** the browser returns to the page before the river page

### Requirement: Accessible and responsive river page
The river page SHALL meet the site-accessibility spec: every control, every shown mark and every list row reachable and operable from the keyboard with a visible focus, controls and list rows at least 44 × 44 px on phones, text contrast as on the reservoir pages. A gauge whose mark is not shown SHALL be reachable through the list. The page MUST NOT scroll sideways at any width from 320 px.

#### Scenario: Keyboard only
- **WHEN** a visitor uses only the keyboard
- **THEN** they can zoom, move to a basin, filter, search, select any gauge, copy its link and close the card

#### Scenario: Automatic check
- **WHEN** the river page is checked with axe on desktop and phone, with and without an open card
- **THEN** it reports no violations
