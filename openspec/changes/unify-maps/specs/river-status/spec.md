# Spec Delta

## MODIFIED Requirements

### Requirement: State from the usual flows
Every gauge SHALL have exactly one state, the first of these that applies:

1. "Bez aktuálních dat": it has no value, or its newest value is older than 36 hours at the visitor's time.
2. "Bez srovnání": it has no flow, or ČHMÚ publishes no Q90 or Q270 for it.
3. "Nízký průtok": flow < Q270.
4. "Vysoký průtok": flow > Q90.
5. "Běžný průtok": otherwise.

Q90 and Q270 are the flows ČHMÚ gives as exceeded on 90 and 270 days of an average year (1991–2020). The comparison is with the whole year, never with the season.

#### Scenario: Thresholds
- **WHEN** a gauge has Q270 = 0,848 m³/s and Q90 = 2,63 m³/s
- **THEN** a flow of 0,84 is "Nízký průtok", 0,848 and 2,63 are "Běžný průtok", and 2,66 is "Vysoký průtok"

#### Scenario: Level only
- **WHEN** a gauge publishes a level and no flow
- **THEN** its state is "Bez srovnání" and its level is shown

#### Scenario: Old value
- **WHEN** a visitor loads the page 37 hours after a gauge's newest value
- **THEN** the gauge is "Bez aktuálních dat", and its card says "Poslední měření je starší než 36 hodin." and still shows the last value with its time

### Requirement: Place in the year
For a gauge with a state of "Nízký průtok", "Běžný průtok" or "Vysoký průtok", the card SHALL say on about how many days of an average year the gauge carries at least that flow, interpolated between the points of ČHMÚ's flow-duration curve on a logarithmic scale of flow and rounded to whole days: "Aspoň tolik vody tu teče asi 233 dní v roce." At or above the 30-day flow it SHALL say "Aspoň tolik vody tu teče méně než 30 dní v roce.", at or below the 364-day flow "Aspoň tolik vody tu teče skoro celý rok." The card SHALL also show the flow on a scale with the two thresholds, Q270 and Q90, written out.

#### Scenario: Between two points
- **WHEN** the curve gives 0,964 m³/s for 240 days and 0,848 m³/s for 270 days, and the flow is 0,906 m³/s
- **THEN** the card says "Aspoň tolik vody tu teče asi 255 dní v roce."

#### Scenario: No comparison
- **WHEN** a gauge is "Bez srovnání"
- **THEN** the card says "Stanice měří jen výšku hladiny, průtok ne." or "ČHMÚ pro tuto stanici nezveřejňuje běžné průtoky.", whichever is the reason
