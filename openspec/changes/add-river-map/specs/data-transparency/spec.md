# Spec Delta

## ADDED Requirements

### Requirement: River data source
The river page and every gauge's card SHALL name ČHMÚ as the source, with the licence CC BY 4.0 on the page, give the measurement time of the card's values, and carry "data bez záruky, neověřená". The river page's header SHALL show the time of the last successful river collection. Nothing on the river page may suggest that the site is run by ČHMÚ or a Povodí.

#### Scenario: Card source line
- **WHEN** a visitor opens a gauge's card
- **THEN** it says "Zdroj: ČHMÚ, data bez záruky, neověřená", shows the measurement time, and links "Aktuální stav na webu ČHMÚ" to that gauge's page at ČHMÚ

#### Scenario: Licence
- **WHEN** a visitor reads the line under the river map
- **THEN** it says "Data o řekách: Český hydrometeorologický ústav, otevřená data, licence CC BY 4.0, neověřená, bez záruky" and credits OpenStreetMap, the relief and the border as the reservoir map does

### Requirement: Once a day, said openly
The river page SHALL say above the map: "Stav se načítá jednou denně. Řeky se mění rychle, aktuální hodnotu najdete u ČHMÚ."

#### Scenario: Visitor on the river page
- **WHEN** a visitor opens https://stavvody.cz/reky/
- **THEN** the sentence is visible without scrolling on a desktop screen

### Requirement: River methodology
The methodology page SHALL explain the river map: where the data come from and how often, what the three states compare, that the comparison is with the whole year, the 36-hour rule, what the flood-stage mark is, how gauges on paddling rivers are ordered first and that the list holds no limits, and that the map does not say whether a river can be paddled.

#### Scenario: Visitor asks what "Hodně vody" means
- **WHEN** a visitor reads the methodology page
- **THEN** it says that "Hodně vody" is a flow that the gauge exceeds on fewer than 90 days of an average year
