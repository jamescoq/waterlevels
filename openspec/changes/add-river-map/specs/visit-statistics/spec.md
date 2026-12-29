# Spec Delta

## MODIFIED Requirements

### Requirement: Visit counting
The site SHALL report each page load on https://stavvody.cz to a visit counter as one visit to the page's path. Selecting stations or gauges within a loaded page MUST NOT count as further visits.

#### Scenario: Page load
- **WHEN** a visitor loads https://stavvody.cz
- **THEN** one visit to "/" is reported to the visit counter

#### Scenario: Browsing stations
- **WHEN** a visitor selects five stations after the page has loaded
- **THEN** no further visit is reported

#### Scenario: Arriving on a station page
- **WHEN** a visitor opens https://stavvody.cz/nadrz/slezska-harta/
- **THEN** one visit to "/nadrz/slezska-harta/" is reported

#### Scenario: Arriving through an old shared link
- **WHEN** a visitor opens https://stavvody.cz/?stanice=pod-slezska-harta
- **THEN** one visit to "/nadrz/slezska-harta/" is reported

#### Scenario: River page
- **WHEN** a visitor opens https://stavvody.cz/reky/?vodocet=sazava-kacov and then selects five other gauges
- **THEN** one visit to "/reky/" is reported, and nothing more
