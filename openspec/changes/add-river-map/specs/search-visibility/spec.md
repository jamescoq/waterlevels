# Spec Delta

## ADDED Requirements

### Requirement: River page readable without JavaScript
The page https://stavvody.cz/reky/ SHALL contain in the HTML delivered by the server its headline with the day's numbers, both notes, and the list of all gauges with river, name, state and flow or level. It SHALL have its own title, description and canonical address. The map MAY be drawn only in the browser.

#### Scenario: Crawler without JavaScript
- **WHEN** a client that does not run JavaScript fetches https://stavvody.cz/reky/
- **THEN** the HTML contains the headline and every gauge's river, name and state

#### Scenario: Same content after the browser takes over
- **WHEN** a browser loads the page and runs its script
- **THEN** the page shows the same content without first showing a loading skeleton

## MODIFIED Requirements

### Requirement: Crawler and AI files
The site SHALL serve `robots.txt` allowing all crawlers and naming the sitemap, `sitemap.xml` listing the home page, the methodology page, the river page and every station page with the build date, `llms.txt` describing the site, both maps and their data files, and `stav.md`, a daily plain-text summary of every station.

#### Scenario: Sitemap
- **WHEN** a crawler fetches https://stavvody.cz/sitemap.xml
- **THEN** it lists 1 + 1 + 1 + the number of shown stations addresses, each with the build date

#### Scenario: AI assistant reads the summary
- **WHEN** an AI tool fetches https://stavvody.cz/stav.md
- **THEN** it gets the day's headline, the measurement date, a row per station with status, fill and level, the sources and the note that the site is unofficial

#### Scenario: AI assistant finds the river data
- **WHEN** an AI tool fetches https://stavvody.cz/llms.txt
- **THEN** it names https://stavvody.cz/reky/ and https://stavvody.cz/data/rivers.json, says the river values are collected once a day from ČHMÚ, and says the site does not state whether a river can be paddled
