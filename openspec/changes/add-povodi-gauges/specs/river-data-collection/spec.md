# Spec Delta

## ADDED Requirements

### Requirement: Daily collection from the Povodí
After the reservoirs and ČHMÚ's gauges, the local collection SHALL read the river overview page of each of the five Povodí once per Prague calendar day and store `rivers/povodi.json` on the `data` branch: for every registered gauge the level, the flow and their time, and per Povodí the time of its last successful reading. It MUST send the project's User-Agent, obey robots.txt, keep at least two seconds between requests to one host, and MUST NOT run on GitHub or in forks.

#### Scenario: Normal morning
- **WHEN** the local collection runs and all five Povodí answer
- **THEN** it reads five overview pages, and the site is deployed with the new values

#### Scenario: Page still loading
- **WHEN** a portal answers "Prosím, čekejte, načítám data"
- **THEN** the page is asked for again later, at most as often as for the reservoirs, and otherwise that Povodí counts as failed

#### Scenario: One Povodí fails
- **WHEN** Povodí Ohře does not answer and the other four do
- **THEN** its gauges keep their last values and times, the other four are stored, and the command ends with an error naming Povodí Ohře

#### Scenario: Changed table
- **WHEN** the overview page lacks an expected heading
- **THEN** that Povodí counts as failed and none of its values are stored

#### Scenario: One unreadable gauge
- **WHEN** a cell of one gauge holds a text the collection does not understand and the other gauges can be read
- **THEN** that gauge keeps its last value and is named in the run's log, and the portal's other gauges are stored

#### Scenario: Most gauges unreadable
- **WHEN** fewer than 70 % of a Povodí's registered gauges can be read
- **THEN** that Povodí counts as failed and none of its values are stored

#### Scenario: Value from an earlier day
- **WHEN** a page created on 31. 12. gives a value as "9 ( 14:30 )30.12.2026"
- **THEN** its time is 30. 12. 14:30

#### Scenario: Hour after the page's clock
- **WHEN** a page created on 30. 12. at 0:05 gives a value from 23:50
- **THEN** the value is stored with 29. 12. 23:50

### Requirement: Registry of Povodí gauges
Each Povodí gauge used SHALL be listed in a registry in the repository, either as the same place as a ČHMÚ gauge or as a new gauge with a name, a verified place and an address of its own. The build MUST fail when two gauges share an address, when two entries claim the same ČHMÚ gauge, or when the mean flows of a pair differ by 30 % or more without a written reason. A gauge on an overview page that the registry lacks SHALL be named in the run's log and not published.

#### Scenario: Wrong pair
- **WHEN** Opatovice nad Labem (mean flow 0,17 times that of Ústí) is entered as Ústí nad Labem
- **THEN** the check fails and names both
