# Spec Delta

## MODIFIED Requirements

### Requirement: No data
A station SHALL be shown from the newest snapshot that holds its source, when that snapshot is under 36 hours old, and otherwise from the latest snapshot. It SHALL have the status "Bez dat" when its source delivered no usable data in that snapshot (recorded as "failed", "blocked", "partial" or "paused"), or when it has no measurement from the last 36 hours. The 36-hour check of the measurement MUST use the viewer's current time, so it holds even when the site has not been rebuilt.

#### Scenario: Source failed once
- **WHEN** the latest snapshot records the station's source as "failed" and a snapshot from 24 hours earlier holds its measurement
- **THEN** the station shows that measurement with its time and is rated by it

#### Scenario: Source failed
- **WHEN** the latest snapshot records the station's source as "failed" and no snapshot from the last 36 hours holds the source
- **THEN** the station's status is "Bez dat"

#### Scenario: Source returned too few rows
- **WHEN** the latest snapshot records the station's source as "partial" and no snapshot from the last 36 hours holds the source
- **THEN** the station's status is "Bez dat"

#### Scenario: Source paused
- **WHEN** the latest snapshot records the station's source as "paused" and no snapshot from the last 36 hours holds the source
- **THEN** the station's status is "Bez dat"

#### Scenario: Collection stopped
- **WHEN** a visitor opens the site 37 hours after the station's latest measurement and no newer data was published
- **THEN** the station's status is "Bez dat"
