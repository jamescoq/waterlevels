# Spec Delta

## MODIFIED Requirements

### Requirement: Status precedence
Each shown station SHALL have exactly one status, taken from the first rule that matches in this order: "Bez dat", "Plánované snížení", "Jen hladina" for a storage zone of zero height, "Nad zásobní hladinou", "Jen hladina" for the other reasons, "Vysoká zásoba", "Střední zásoba", "Nízká zásoba".

#### Scenario: Planned drawdown at low fill
- **WHEN** a station has an active planned-drawdown entry and its storage zone is 20 % full
- **THEN** its status is "Plánované snížení", not "Nízká zásoba"

#### Scenario: No data wins over a planned drawdown
- **WHEN** a station has an active planned-drawdown entry and its source failed today
- **THEN** its status is "Bez dat"

#### Scenario: Zero-height storage zone wins over retention in use
- **WHEN** a station's storage level equals its permanent pool, its level is 170.14 m against a storage level of 170.00 m, and its filled retention volume is 1.43 mil. m³
- **THEN** its status is "Jen hladina", not "Nad zásobní hladinou"

### Requirement: Level only
A station SHALL have the status "Jen hladina" when its portal defines no storage zone for it, when its storage level is not above its permanent pool (a storage zone of zero height), or when its portal does not publish its storage fill. It SHALL show its level without a fill percentage or fill rating, and SHALL count as outside the rating. For a storage zone of zero height, the portal's fill and filled storage volume MUST NOT be shown anywhere, because they can only be 0 % or 100 %.

#### Scenario: No storage zone
- **WHEN** the station's storage zone is marked as not defined
- **THEN** the station's status is "Jen hladina" and it shows its level without a fill percentage
- **AND** it counts towards "mimo hodnocení"

#### Scenario: Fill not published
- **WHEN** the station has a storage zone, the portal left its fill blank, and its level was measured today
- **THEN** the station's status is "Jen hladina", not "Bez dat"

#### Scenario: Zero-height storage zone reported as empty
- **WHEN** VD Nové Mlýny - Střední nádrž has a storage level and a permanent pool of 170.00 m, its level is 170.00 m, and Povodí Moravy reports its storage zone as 0 % full
- **THEN** its status is "Jen hladina", not "Nízká zásoba"
- **AND** the map, card, headline and FAQ show no fill percentage for it and leave it out of the least filled reservoirs

#### Scenario: Zero-height storage zone reported as full
- **WHEN** the same station's level is 170.02 m and Povodí Moravy reports its storage zone as 100 % full
- **THEN** its status is still "Jen hladina" and it shows no fill percentage
