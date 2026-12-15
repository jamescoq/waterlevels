# Spec Delta

## ADDED Requirements

### Requirement: Run from the owner's computer
The owner SHALL be able to run the collection from their own computer with one command that stores the snapshot on the data branch and updates the site. The command MUST publish nothing when no snapshot could be stored, and SHALL offer a dry run that publishes nothing.

#### Scenario: Portal unreachable from GitHub
- **WHEN** Povodí Moravy does not answer GitHub's runners but answers the owner's computer, and the owner runs the command
- **THEN** the day's snapshot records Moravy as "ok" and the site shows its stations

#### Scenario: GitHub run finished meanwhile
- **WHEN** a GitHub run stores its snapshot while a local run is collecting
- **THEN** the local run publishes nothing, says so, and can be run again

#### Scenario: Dry run
- **WHEN** the owner runs the command with `--dry-run`
- **THEN** it collects the data, shows what would change and publishes nothing

## MODIFIED Requirements

### Requirement: Daily collection
The system SHALL collect current measurements from every configured Povodí source once per day, after the portals publish their 07:00 values (Europe/Prague time), and SHALL produce one snapshot for the current Prague calendar date.

#### Scenario: Scheduled run
- **WHEN** the daily schedule fires
- **THEN** the system fetches the overview and volumes pages of each configured source
- **AND** stores a snapshot named after the current Prague calendar date

#### Scenario: Second run on the same day
- **WHEN** a run is started on a day that already has a snapshot
- **THEN** the new snapshot replaces that day's snapshot
- **AND** a source that the new run could not collect and the earlier one did keeps its earlier values, with a warning in the snapshot

### Requirement: Paused sources
The owner SHALL be able to pause a source, with a reason, when it cannot be collected, for example because it blocks automated access. The system MUST NOT send any request to a paused source and SHALL record it as "paused". A pause MAY hold only for GitHub's runners; a run from the owner's computer then collects the source, at most once a day.

#### Scenario: Daily run with Povodí Ohře paused
- **WHEN** a daily run executes on GitHub while Povodí Ohře is paused
- **THEN** no request is sent to sap.poh.cz
- **AND** the run records Ohře as "paused"

#### Scenario: Source collected locally
- **WHEN** the owner runs the collection from their computer and the day's snapshot has no Ohře values
- **THEN** the system collects Ohře like any other source

#### Scenario: Source already collected today
- **WHEN** the owner runs the collection again on a day whose snapshot has Ohře values
- **THEN** no request is sent to sap.poh.cz and the values are kept

#### Scenario: Source resumed
- **WHEN** the owner removes the pause and the next daily run executes
- **THEN** the system collects that source like any other
