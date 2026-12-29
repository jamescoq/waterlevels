# Spec Delta

## MODIFIED Requirements

### Requirement: Headline and notes
Above the map the river page SHALL show a headline naming the most common of the three rated states and its count among the gauges that have one, for example "Na 194 z 450 stanic je vysoký průtok"; when two states are equally common, the order is high, usual, low. Under it SHALL stand one paragraph: "Průtok porovnáváme s tím, co je na stanici během roku běžné. Neříká, jestli je řeka sjízdná. Stav se načítá jednou denně, aktuální hodnotu najdete u ČHMÚ." When no gauge is rated, the headline SHALL be "Aktuální data o řekách nejsou k dispozici".

#### Scenario: Counts
- **WHEN** 90 gauges are "Nízký průtok", 166 "Běžný průtok" and 194 "Vysoký průtok"
- **THEN** the headline is "Na 194 z 450 stanic je vysoký průtok"

#### Scenario: Usual flow prevails
- **WHEN** 60 gauges are "Nízký průtok", 290 "Běžný průtok" and 100 "Vysoký průtok"
- **THEN** the headline is "Na 290 z 450 stanic je běžný průtok"

#### Scenario: Collection has failed for days
- **WHEN** every gauge is "Bez aktuálních dat"
- **THEN** the headline is "Aktuální data o řekách nejsou k dispozici"

### Requirement: Marks by state
Each gauge on the map SHALL be a circle of one size for all gauges, filled like a glass: "Nízký průtok" amber and nearly empty, "Běžný průtok" light blue and half full, "Vysoký průtok" strong blue and full, "Bez srovnání" grey with a waterline, "Bez aktuálních dat" grey with a dashed outline. A gauge at a flood stage SHALL carry a violet ring. No state may be green or red, and a gauge on a paddling river MUST look like any other. Each mark's name for assistive technology SHALL be "{river} – {gauge}: {state}". The legend follows the map-controls spec.

#### Scenario: Greyscale
- **WHEN** the map is viewed in greyscale
- **THEN** the five states still differ by how full the circle is and by its outline

#### Scenario: Flood stage
- **WHEN** a gauge carries the 1st flood stage
- **THEN** its mark has the ring, and its count stands above the map as "povodňový stupeň"

### Requirement: List, search and filter
Beside the map (under it on narrow screens) the page SHALL list all gauges, sorted by river name in Czech order and then by mean flow, each row with its mark, river, gauge name, state and flow in m³/s, or level in cm when there is no flow. The list SHALL show 60 rows at first and offer "Zobrazit další". Search, the checkbox, the count and the filter follow the map-controls spec.

#### Scenario: Search without diacritics
- **WHEN** a visitor types "sazava"
- **THEN** the list shows the gauges of the Sázava and of rivers whose name contains it, such as Moravská Sázava, with their count

#### Scenario: Filter
- **WHEN** a visitor activates "vysoký průtok" above the map
- **THEN** the map and the list show only gauges with that state, and the map's count speaks only of them

#### Scenario: Select from the list
- **WHEN** a visitor activates a row
- **THEN** the map moves to that gauge at 4× or closer and its card opens

### Requirement: Gauge card
Selecting a gauge on the map or in the list SHALL open its card in place of the list: the river as its title, the gauge's name and area ("Kácov · povodí Vltavy"), the state in words with its mark, the sentence and scale of the river-status spec, any flood stage and affected note, then the flow, the level, the change of each, and "Měřeno" with the time, the source line and link of the data-transparency spec, and "Neříká, jestli je řeka sjízdná." "← Zpět na seznam" and the Escape key SHALL close it. On a phone the card SHALL open as a sheet over at most the lower half of the screen, with the selected gauge still visible on the map. Screen readers SHALL be told only the gauge's river, name and state when the selection changes.

#### Scenario: Card of a rated gauge
- **WHEN** a visitor selects Sázava – Kácov while it is "Běžný průtok"
- **THEN** the card shows "Sázava", "Kácov · povodí Vltavy", "Běžný průtok", the days sentence, the scale, flow, level, both changes and the measurement time

#### Scenario: Phone
- **WHEN** a visitor on a 375 px wide screen taps a mark
- **THEN** the card covers at most half of the screen and the mark is visible above it

## REMOVED Requirements

### Requirement: Zoom and pan
**Reason**: both maps zoom now.
**Migration**: the requirement moved to the map-controls spec unchanged in substance.

### Requirement: Chosen basin
**Reason**: both maps have the menu now, and it narrows the list, so a gauge of another basin can no longer be chosen there.
**Migration**: see "Chosen basin" in the map-controls spec.
