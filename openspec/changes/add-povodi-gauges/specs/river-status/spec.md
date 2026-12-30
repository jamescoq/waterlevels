# Spec Delta

## ADDED Requirements

### Requirement: Flow from the Povodí
A ČHMÚ gauge SHALL show the paired Povodí gauge's flow, with its time, only when ČHMÚ gives no flow for it.

#### Scenario: Missing flow
- **WHEN** ČHMÚ gives Labe – Nymburk a level only and Povodí Labe a flow of 85,17 m³/s
- **THEN** the gauge shows 85,17 m³/s from Povodí Labe and is compared with ČHMÚ's usual flows

#### Scenario: Both have a flow
- **WHEN** both give a flow
- **THEN** ČHMÚ's is shown

### Requirement: Estimated comparison
A gauge with a flow and without ČHMÚ's Q90 and Q270 SHALL be compared by limits estimated from the Povodí's mean flow and Q355: low below 0,201 × Qa + 1,02 × Q355, high above 1,085 × Qa + 0,172 × Q355. Without both numbers it is "Bez srovnání". The card SHALL say "Srovnání je odhad z průměrného průtoku a hranice sucha.", give both limits with "asi", and MUST NOT say on how many days a year there is that much water.

#### Scenario: Estimate
- **WHEN** a gauge has Qa 10 m³/s and Q355 1 m³/s
- **THEN** a flow under 3,03 m³/s is "Nízký průtok", over 11,022 m³/s "Vysoký průtok", and in between "Běžný průtok"

#### Scenario: Mean flow only
- **WHEN** a gauge has a mean flow and no Q355
- **THEN** it is "Bez srovnání"
