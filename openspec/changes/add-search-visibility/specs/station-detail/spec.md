# Spec Delta

## MODIFIED Requirements

### Requirement: Shareable link
The card SHALL offer "Odkaz na tuto nádrž", which copies the station's page address, of the form https://stavvody.cz/nadrz/{slug}/. Opening that address SHALL show the site with that station selected. Links of the older form https://stavvody.cz/?stanice={station id} SHALL keep working.

#### Scenario: Open a shared link
- **WHEN** a visitor opens https://stavvody.cz/nadrz/slezska-harta/
- **THEN** the site loads with Slezská Harta selected and its card open

#### Scenario: Old shared link
- **WHEN** a visitor opens https://stavvody.cz/?stanice=pod-slezska-harta
- **THEN** the site loads with Slezská Harta selected and its card open

#### Scenario: Unknown station id
- **WHEN** a visitor opens a `?stanice=` link with a station id that does not exist
- **THEN** the site loads with no station selected and shows no error page

#### Scenario: Back button
- **WHEN** a visitor selects five stations one after another and presses the browser's back button
- **THEN** the browser leaves the site or returns to the page before it, rather than stepping through the five selections
