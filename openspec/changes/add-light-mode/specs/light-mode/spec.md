# Spec Delta

## Purpose

Lets visitors read the site in light or dark colours, as their device or they themselves choose.

## ADDED Requirements

### Requirement: Mode of the device first
Every page SHALL be light on a device set to light and dark on a device set to dark, also without JavaScript, and SHALL follow the device when its setting changes. A page MUST NOT be painted in one mode and then change to the other while loading.

#### Scenario: First visit on a light phone
- **WHEN** a visitor whose phone is in light mode opens https://stavvody.cz/ for the first time
- **THEN** the page and its map are light, and nothing is stored in the device

### Requirement: Button that changes the mode
The header of every page SHALL carry a button named by the mode it leads to, "Světlý režim" or "Tmavý režim", at least 44 px to touch on phones. A choice that differs from the device SHALL hold on all pages and on later visits; choosing the device's own mode again SHALL remove what was stored. When the browser refuses storage, the button SHALL still change the open page. Without JavaScript the button MUST NOT be shown.

#### Scenario: Choice is kept
- **WHEN** a visitor with a dark device activates "Světlý režim" and opens the river map
- **THEN** the river map is light

#### Scenario: Back to the device's mode
- **WHEN** the visitor then activates "Tmavý režim"
- **THEN** the page is dark and nothing is stored in the device

### Requirement: Same meaning, readable in both
Both modes SHALL use the same hue for the same status, and the marks SHALL differ by shape as before. Text MUST have a contrast of at least 4.5:1 and the marks of statuses at least 3:1 against the panel behind the map.

#### Scenario: Medium storage in the light mode
- **WHEN** a visitor opens the card of a reservoir with "Střední zásoba" in the light mode
- **THEN** the status is amber as in the dark mode, and its text has a contrast of at least 4.5:1
