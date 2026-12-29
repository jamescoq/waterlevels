# Spec Delta

## MODIFIED Requirements

### Requirement: Once a day, said openly
The river page SHALL say above the map: "Stav se načítá jednou denně, aktuální hodnotu najdete u ČHMÚ."

#### Scenario: Visitor on the river page
- **WHEN** a visitor opens https://stavvody.cz/reky/
- **THEN** the sentence is visible without scrolling on a desktop screen

### Requirement: River methodology
The methodology page SHALL explain the river map: where the data come from and how often, what the three states compare, that the comparison is with the whole year, the 36-hour rule, what the flood-stage mark is, how gauges on paddling rivers are ordered first and that the list holds no limits, and that the map does not say whether a river can be paddled.

#### Scenario: Visitor asks what "Vysoký průtok" means
- **WHEN** a visitor reads the methodology page
- **THEN** it says that "Vysoký průtok" is a flow that the gauge exceeds on fewer than 90 days of an average year

## ADDED Requirements

### Requirement: Which Povodí a reservoir belongs to
The methodology page SHALL say that the reservoir map and its list sort reservoirs by the Povodí that manages them, and that some of them lie outside that river's basin.

#### Scenario: Visitor wonders about Fláje
- **WHEN** a visitor sees VD Fláje outside the outlined basin of the Ohře
- **THEN** the methodology page explains why it belongs to Povodí Ohře
