# Spec Delta

## MODIFIED Requirements

### Requirement: Full list grouped by Povodí
The site SHALL list every shown station beside the map (under it on phones), grouped by Povodí, with the tools of the map-controls spec above it. Each row SHALL show the station's name, status and fill or level. Each group's heading SHALL carry the number of rows shown in it, and a group with none SHALL be left out.

#### Scenario: Grouping
- **WHEN** the visitor opens the site
- **THEN** stations appear under a heading for their Povodí

#### Scenario: Narrowed list
- **WHEN** a search leaves stations of two Povodí
- **THEN** the list shows two groups, each with the number of its rows

### Requirement: Link between list and map
On desktop, hovering over a list row SHALL highlight that station's circle on the map, and clicking a row SHALL select the station.

#### Scenario: Hover a row
- **WHEN** a visitor hovers over the row for Slezská Harta
- **THEN** the Slezská Harta circle is highlighted on the map

#### Scenario: Click a row
- **WHEN** a visitor clicks a row
- **THEN** the station is selected and its card opens in place of the list

### Requirement: Two interactions to any station
Any single station's level SHALL be reachable in at most two interactions from the first view, on desktop and on phones.

#### Scenario: Desktop
- **WHEN** a visitor on desktop wants a station whose circle is not labelled
- **THEN** typing its name and clicking its row shows its level

#### Scenario: Phone
- **WHEN** a visitor on a phone wants a station further down the list
- **THEN** scrolling to it and tapping its row shows its level

## REMOVED Requirements

### Requirement: Phone starts on the list
**Reason**: there are no tabs to start on; the list stands under the map and a card opens over it.
**Migration**: see "Card in place of the list" in the map-controls spec.
