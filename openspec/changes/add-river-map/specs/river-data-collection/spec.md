# Spec Delta

## Purpose

Collects the level and flow of ČHMÚ's river gauges once a day from ČHMÚ's open data, with a small and predictable load, so the river map can be built without visitors' browsers ever contacting ČHMÚ.

## ADDED Requirements

### Requirement: Daily river collection
The system SHALL collect the river gauges once per Prague calendar day and store the result as `rivers/latest.json` on the `data` branch: for every registered gauge the newest level and the newest flow of the day's file with their time, the change of each over the 3 hours before it, and ČHMÚ's affected flag. The command that collects the reservoirs from the owner's computer SHALL collect the rivers too, after it has published the reservoirs, and publish them. The daily workflow on GitHub SHALL collect them as the backup. A run that finds a collection from the same Prague day MUST make no request to ČHMÚ. Forks of the repository MUST NOT contact ČHMÚ.

#### Scenario: Morning run from the owner's computer
- **WHEN** the owner's scheduled task runs the local collection and ČHMÚ answers
- **THEN** the reservoir data are published first, then `rivers/latest.json` holds, for every gauge whose file had a value, the newest one, and the site is deployed with it

#### Scenario: GitHub after the morning run
- **WHEN** GitHub's daily workflow runs on a day when the rivers were already collected
- **THEN** it sends no request to ČHMÚ and succeeds

#### Scenario: Computer off
- **WHEN** no local run happened that day and GitHub's daily workflow runs
- **THEN** the workflow collects the rivers and the site is deployed with them

#### Scenario: Newest value
- **WHEN** a gauge's file ends with a level of 103 cm and a flow of 2,65995 m³/s at 09:30 UTC
- **THEN** the gauge is stored with level 103, flow 2,65995 and the time 09:30 UTC

### Requirement: Limited load on ČHMÚ
A run MUST make at most one robots.txt request, one request for the gauge list and one request per registered gauge, plus at most two retries per file after a network error or a 5xx response. Requests MUST be sequential and at least half a second apart. A run MUST stop when 10 files in a row fail.

#### Scenario: Request count
- **WHEN** a run completes without errors with 547 registered gauges
- **THEN** it made 549 requests

#### Scenario: ČHMÚ is down
- **WHEN** ČHMÚ answers every request with an error
- **THEN** the run stops after the tenth gauge file and fails

### Requirement: Identification and robots.txt for ČHMÚ
Every request MUST carry the project's User-Agent, which names stavvody.cz and gives a contact address. The system MUST obey the host's robots.txt.

#### Scenario: Files disallowed
- **WHEN** the host's robots.txt disallows the gauge files
- **THEN** the system fetches none of them, and the run fails saying it is blocked

### Requirement: Gaps keep the last value
A gauge whose file is missing, empty or unreadable SHALL keep its entry from the previous `rivers/latest.json`, with that entry's time. When fewer than 70 % of the registered gauges give a value, the run MUST fail and MUST leave `rivers/latest.json` as it was.

#### Scenario: One gauge fails
- **WHEN** one gauge's file returns 404 and the others are read
- **THEN** the new file holds that gauge's previous value and time, and the run succeeds

#### Scenario: Most gauges fail
- **WHEN** 300 of 547 gauges give a value
- **THEN** the run fails and `rivers/latest.json` is unchanged

### Requirement: Values as published
A value SHALL be stored as ČHMÚ publishes it. A value that is not a finite number, and a flow below zero, MUST be treated as missing.

#### Scenario: Broken value
- **WHEN** a gauge's newest flow is null and its newest level is 88 cm
- **THEN** the gauge is stored with the level and no flow

### Requirement: Gauge registry
The gauges, their names, positions, flood thresholds, usual flows and order on the map SHALL come from a registry committed in the repository and rebuilt by hand from ČHMÚ's open data. A gauge in ČHMÚ's list that the registry lacks MUST NOT be published, and SHALL be named in the run's log and in `rivers/latest.json`. Rebuilding the registry MUST fail when two gauges would get the same address, or when an entry of the paddling-river list matches no gauge.

#### Scenario: New gauge at ČHMÚ
- **WHEN** ČHMÚ's list holds a gauge that the registry does not
- **THEN** the site does not show it, and the run names it

#### Scenario: Misspelt paddling river
- **WHEN** the paddling-river list holds "Sazava"
- **THEN** rebuilding the registry fails and names the entry

### Requirement: River failure is contained
A failed river collection MUST NOT stop the reservoir data from being stored and deployed, and a failed reservoir collection MUST NOT stop the rivers. A failure SHALL be reported: by the local command's error, and on GitHub by a failed job so the owner is emailed. The site SHALL build when `rivers/latest.json` does not exist, with every gauge "Bez aktuálních dat".

#### Scenario: ČHMÚ unreachable in the morning
- **WHEN** the local run publishes the reservoirs and the river collection then fails
- **THEN** the site shows the day's reservoir data and the previous river data, and the command ends with an error that names the river collection

#### Scenario: ČHMÚ unreachable for the backup
- **WHEN** GitHub's river job fails and its reservoir job succeeds
- **THEN** the site is deployed with the reservoir data, and the owner gets GitHub's email about the failed job
