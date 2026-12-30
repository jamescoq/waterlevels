# Spec Delta

## ADDED Requirements

### Requirement: Povodí gauges on the map
The map, the list, the search and the basin menu SHALL treat a Povodí gauge as any other. The map MUST NOT show the outflows of Orlík, Kamýk, Slapy, Štěchovice, Hněvkovice and Kořensko, artificial channels, Austrian gauges, or two marks for one gauge. Addresses of ČHMÚ gauges MUST NOT change.

#### Scenario: Search
- **WHEN** a visitor searches for "Topělec"
- **THEN** the list offers Otava – Topělec, and choosing it moves the map there

#### Scenario: Old link
- **WHEN** a visitor opens `/reky/?vodocet=sazava-kacov`
- **THEN** the same gauge opens as before

## MODIFIED Requirements

### Requirement: Switch between the maps
Under the wordmark every page SHALL carry a strip as wide as the page with two links, "Nádrže" to https://stavvody.cz/ and "Řeky" to https://stavvody.cz/reky/, with the current one filled and marked for assistive technology. On wide screens each link SHALL say what its map shows, "naplnění přehrad" and "průtoky a hladiny", without a number of places, and the other map's link SHALL carry "Zobrazit →". Each link SHALL be at least 44 px high. The river page's wordmark and title SHALL say "Stav řek". The reservoir pages MUST NOT load the river page's script or data.

#### Scenario: From reservoirs to rivers
- **WHEN** a visitor on the home page activates "Řeky"
- **THEN** https://stavvody.cz/reky/ opens with "Řeky" marked as the current page

#### Scenario: Reservoir page stays light
- **WHEN** a visitor loads the home page
- **THEN** the browser requests neither the river script nor `rivers.json`

### Requirement: Detail on zoom
From 2× the map SHALL draw finer river lines and the smaller rivers that have gauges, loaded only then, from a file of at most 200 KB gzipped, which also carries the rivers' names. Below 3× the map SHALL name the river next to its mark. From 3× it SHALL name the gauge next to its mark, and the rivers in view along their lines, larger rivers first and in larger letters; a river without a stretch straight enough SHALL be named level beside its line, only where no other river is near enough for the name to be read as that river's, and a long river SHALL be named again further on. River names have precedence over gauge names. While the map is zoomed or panned the names SHALL only go along with it, and one that would run into a mark or another name is taken away; new places are looked for once the map stands, the nearest to the old ones first. With a basin chosen only rivers inside it are named. The selected gauge SHALL be named as "{river} · {gauge}". A name is left out when it would touch a mark or another name.

#### Scenario: First view
- **WHEN** the river page loads and the visitor does not zoom
- **THEN** the detail file is not requested

#### Scenario: Zoomed in
- **WHEN** the visitor zooms to 4× around Hradec Králové
- **THEN** the smaller gauged rivers are drawn, the Labe and the Orlice are named along their lines, and gauge names stand next to their marks without overlapping
