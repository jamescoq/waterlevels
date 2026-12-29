# Spec Delta

## MODIFIED Requirements

### Requirement: Switch between the maps
Under the wordmark every page SHALL carry a strip as wide as the page with two links, "Nádrže" to https://stavvody.cz/ and "Řeky" to https://stavvody.cz/reky/, with the current one filled and marked for assistive technology. On wide screens each link SHALL say what its map shows, "naplnění {n} přehrad" and "průtoky na {n} stanicích" with the numbers of the registry, and the other map's link SHALL carry "Zobrazit →". Each link SHALL be at least 44 px high. The river page's wordmark and title SHALL say "Stav řek". The reservoir pages MUST NOT load the river page's script or data.

#### Scenario: From reservoirs to rivers
- **WHEN** a visitor on the home page activates "Řeky"
- **THEN** https://stavvody.cz/reky/ opens with "Řeky" marked as the current page

#### Scenario: Reservoir page stays light
- **WHEN** a visitor loads the home page
- **THEN** the browser requests neither the river script nor `rivers.json`
