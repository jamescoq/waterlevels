# Spec Delta

## MODIFIED Requirements

### Requirement: Status counts
The site SHALL show one button per rated status with the number of stations in it, which filters as the map-controls spec says. Stations that are "Bez dat", "Plánované snížení" or "Jen hladina" SHALL be presented together as "mimo hodnocení".

#### Scenario: Stations outside the rating
- **WHEN** 2 stations are "Bez dat", 1 is "Plánované snížení" and 1 is "Jen hladina"
- **THEN** the hero shows 4 stations as "mimo hodnocení"
