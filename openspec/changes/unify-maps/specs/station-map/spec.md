# Spec Delta

## MODIFIED Requirements

### Requirement: Labels
The names of the largest reservoirs SHALL always be shown on desktop. From 2×, on phones too, the other reservoirs SHALL be named where their names touch neither a circle nor another name. Other names SHALL appear on hover, focus or selection. City labels SHALL give way where they would collide with each other or with reservoir labels.

#### Scenario: Small reservoir
- **WHEN** a visitor hovers over the circle of a small reservoir whose name is hidden
- **THEN** its name appears

#### Scenario: Zoomed in on a phone
- **WHEN** a visitor on a phone zooms to 4×
- **THEN** the reservoirs in view carry their names where there is room

### Requirement: Selection from the map
Clicking a circle, pressing Enter on a focused circle, or tapping a circle on a phone SHALL select that station and open its detail card.

#### Scenario: Click on desktop
- **WHEN** a visitor clicks a circle
- **THEN** that station's card takes the list's place in the side panel

#### Scenario: Tap on a phone
- **WHEN** a visitor taps a circle on a phone
- **THEN** that station's card opens as a sheet over the lower half of the screen

### Requirement: Zoom limit
The map SHALL zoom as the map-controls spec says, from the whole country to 8×, which is the size of a region, and MUST NOT offer street-level zoom.

#### Scenario: Zoom gesture
- **WHEN** a visitor pinches or scrolls to zoom on the map
- **THEN** the map never shows more detail than a whole region

## ADDED Requirements

### Requirement: Circles while zooming
At 1× the circles SHALL stand and measure as "Circle size" and "Overlap handling" say. While the map zooms in, a circle SHALL grow much less than the map, to about 1.9 times its size at 8×, and its distance from its true place SHALL stay within twice what it is at 1×, so that neighbours separate and circles come close to their true places.

#### Scenario: Neighbours separate
- **WHEN** two circles overlap at 1× and the visitor zooms to 8×
- **THEN** each stands within 32 px of its true place

### Requirement: Move to a reservoir chosen in the list
When a reservoir chosen in the list is outside the map's view, the map SHALL move to it without changing the zoom; when it is in view, the map SHALL stay.

#### Scenario: Out of view
- **WHEN** the map is at 4× over the Vltava and the visitor chooses VD Slezská Harta in the list
- **THEN** the map moves there at 4×
