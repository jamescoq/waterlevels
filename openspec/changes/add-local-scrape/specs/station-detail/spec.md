# Spec Delta

## MODIFIED Requirements

### Requirement: Note for stations outside the rating
For a station in "Plánované snížení", "Bez dat" or "Jen hladina" the card SHALL show a note box explaining the state. For a planned drawdown it SHALL give the reason and state that the low level is not a sign of drought. For "Jen hladina" it SHALL say whether the dam has no storage zone, its storage zone has zero height, or its Povodí does not publish the fill.

#### Scenario: Dam without a storage zone
- **WHEN** a station is "Jen hladina" because its dam has no storage zone
- **THEN** the note reads, for example, "Tato nádrž nemá vymezený zásobní prostor, proto u ní neuvádíme naplnění."

#### Scenario: Storage zone of zero height
- **WHEN** a station is "Jen hladina" because its storage level equals its permanent pool
- **THEN** the note reads "Zásobní hladina je u této nádrže stejná jako hladina stálého nadržení. Povodí proto uvádí naplnění jen jako 0, nebo 100 %, a my ho neukazujeme."

#### Scenario: Fill not published
- **WHEN** a station is "Jen hladina" because its Povodí does not publish the fill
- **THEN** the note reads, for example, "Povodí u této nádrže naplnění neuvádí."

#### Scenario: Planned drawdown
- **WHEN** a station is in "Plánované snížení" because of dam repairs
- **THEN** the note reads, for example, "Správce hladinu snížil záměrně kvůli opravě hráze. Nejde o projev sucha."

#### Scenario: Source failed
- **WHEN** a station is "Bez dat" because its source has not been collected for 36 hours
- **THEN** the card shows the last known values with their measurement time and a note that today's data is missing

#### Scenario: Source paused
- **WHEN** a station is "Bez dat" because its source is paused
- **THEN** the note says that data from this Povodí is not collected at the moment and points to "Živá data na webu Povodí", for example "Data z Povodí Ohře zatím nestahujeme. Aktuální stav najdete na webu Povodí."

#### Scenario: Paused source with last known values
- **WHEN** a station is "Bez dat" because its source is paused, and an earlier local run collected it
- **THEN** the card shows the last known values and the note reads, for example, "Data z Povodí Ohře nestahujeme každý den. Poslední známé hodnoty jsou z 15. 12. 2026, aktuální stav najdete na webu Povodí."
