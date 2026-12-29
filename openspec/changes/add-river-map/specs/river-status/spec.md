# Spec Delta

## Purpose

Says how much water a river gauge carried at its last daily measurement compared with what is usual there, in words a paddler understands, without claiming that a river can be paddled.

## ADDED Requirements

### Requirement: State from the usual flows
Every gauge SHALL have exactly one state, the first of these that applies:

1. "Bez aktuálních dat": it has no value, or its newest value is older than 36 hours at the visitor's time.
2. "Bez srovnání": it has no flow, or ČHMÚ publishes no Q90 or Q270 for it.
3. "Málo vody": flow < Q270.
4. "Hodně vody": flow > Q90.
5. "Běžně vody": otherwise.

Q90 and Q270 are the flows ČHMÚ gives as exceeded on 90 and 270 days of an average year (1991–2020). The comparison is with the whole year, never with the season.

#### Scenario: Thresholds
- **WHEN** a gauge has Q270 = 0,848 m³/s and Q90 = 2,63 m³/s
- **THEN** a flow of 0,84 is "Málo vody", 0,848 and 2,63 are "Běžně vody", and 2,66 is "Hodně vody"

#### Scenario: Level only
- **WHEN** a gauge publishes a level and no flow
- **THEN** its state is "Bez srovnání" and its level is shown

#### Scenario: Old value
- **WHEN** a visitor loads the page 37 hours after a gauge's newest value
- **THEN** the gauge is "Bez aktuálních dat", and its card says "Poslední měření je starší než 36 hodin." and still shows the last value with its time

### Requirement: Flood stage
A gauge whose newest value reaches ČHMÚ's threshold for flood stage 1, 2 or 3 SHALL carry the highest stage reached, compared by level or by flow as ČHMÚ states for that gauge. The stage SHALL be worded "{N}. povodňový stupeň podle ČHMÚ v čase měření". The site MUST NOT add wording of danger or warning of its own, and a gauge that is "Bez aktuálních dat" MUST NOT carry a stage.

#### Scenario: Second stage by level
- **WHEN** a gauge compared by level has thresholds 165, 200 and 220 cm and its newest level is 204 cm
- **THEN** it carries "2. povodňový stupeň podle ČHMÚ v čase měření"

#### Scenario: No thresholds
- **WHEN** ČHMÚ publishes no flood thresholds for a gauge
- **THEN** it carries no stage, whatever its level

### Requirement: Change before the measurement
The card SHALL give, under "Změna za 3 hodiny před měřením", the change of the flow and of the level over the 3 hours before the newest value: "↗ +4 cm", "↘ −0,12 m³/s", or "beze změny" for less than 1 cm or less than 0,005 m³/s. When no value from 2,5 to 3,5 hours earlier was collected, it SHALL say "neznámá".

#### Scenario: Rising
- **WHEN** the newest level is 106 cm at 09:30 and the level at 06:30 was 102 cm
- **THEN** the card says "↗ +4 cm" for the level

#### Scenario: Collected soon after midnight UTC
- **WHEN** the day's file starts less than 2,5 hours before the newest value
- **THEN** the card says "neznámá" for both changes

### Requirement: Place in the year
For a gauge with a state of "Málo vody", "Běžně vody" or "Hodně vody", the card SHALL say on about how many days of an average year the gauge carries at least that flow, interpolated between the points of ČHMÚ's flow-duration curve on a logarithmic scale of flow and rounded to whole days: "Aspoň tolik vody tu teče asi 233 dní v roce." At or above the 30-day flow it SHALL say "Aspoň tolik vody tu teče méně než 30 dní v roce.", at or below the 364-day flow "Aspoň tolik vody tu teče skoro celý rok." The card SHALL also show the flow on a scale with the two thresholds, Q270 and Q90, written out.

#### Scenario: Between two points
- **WHEN** the curve gives 0,964 m³/s for 240 days and 0,848 m³/s for 270 days, and the flow is 0,906 m³/s
- **THEN** the card says "Aspoň tolik vody tu teče asi 255 dní v roce."

#### Scenario: No comparison
- **WHEN** a gauge is "Bez srovnání"
- **THEN** the card says "Stanice měří jen výšku hladiny, průtok ne." or "ČHMÚ pro tuto stanici nezveřejňuje běžné průtoky.", whichever is the reason

### Requirement: Affected measurement
When ČHMÚ marks the newest value as affected, the card SHALL add "Měření může být ovlivněné (led, práce v korytě)".

#### Scenario: Ice
- **WHEN** a gauge's newest value carries ČHMÚ's affected flag
- **THEN** its card shows the note and its state is unchanged
