# Spec Delta

## ADDED Requirements

### Requirement: Fill history
The card of a station with a published storage fill SHALL show a chart "Vývoj naplnění" with one value per measured day for all collected days, on an axis from 0 to 100 %. Values SHALL be shown as published. The chart SHALL be readable without a pointer and without seeing it.

#### Scenario: Station with history
- **WHEN** a visitor opens the card of a station with fills collected since 23 November 2026
- **THEN** the chart shows the line from "23. 11." to the last measured day

#### Scenario: Missing days
- **WHEN** no fill was collected on one or more days between two measured days
- **THEN** a dashed line connects the two measured days and no value is offered for the days between

#### Scenario: Read a day
- **WHEN** a visitor points at, taps or moves with the arrow keys to a day
- **THEN** the chart marks it and shows its date and fill with one decimal place, for example "15. 12. 2026: 23,9 %"

#### Scenario: Change over 30 days
- **WHEN** the station has a fill today and one exactly 30 days earlier
- **THEN** the card says, for example, "Za 30 dní: +5 procentních bodů"

#### Scenario: Shorter or interrupted history
- **WHEN** there is no fill exactly 30 days before the last one, or the station is "Bez dat"
- **THEN** the card names the period from the first measured day within those 30 days, for example "Od 15. 12. do 28. 12.: +18 procentních bodů"

#### Scenario: Source failed
- **WHEN** a station is "Bez dat" today and has history
- **THEN** the chart stays and ends with the last measured day

#### Scenario: Station without a fill
- **WHEN** a station is "Jen hladina", or has fewer than two measured days
- **THEN** the card shows no chart

#### Scenario: History cannot be loaded
- **WHEN** the history file fails to load
- **THEN** the card says "Vývoj naplnění se nepodařilo načíst." and everything else on it works
