# Spec Delta

## Purpose

Lets search engines and AI assistants read, understand and cite the site's daily data, and gives people searching for a single reservoir a page for it.

## ADDED Requirements

### Requirement: Readable without JavaScript
Every page SHALL contain its full content in the HTML delivered by the server: the headline, the summary counts, the list of all stations with status and fill, the FAQ, and on a station page that station's card. The map MAY be drawn only in the browser.

#### Scenario: Crawler without JavaScript
- **WHEN** a client that does not run JavaScript fetches https://stavvody.cz/
- **THEN** the HTML contains the headline with the day's numbers and every shown station's name with its status

#### Scenario: Same content after the browser takes over
- **WHEN** a browser loads a page and runs its script
- **THEN** the page shows the same content without first showing the loading skeleton

### Requirement: A page per station
The site SHALL publish a page for every shown station at `https://stavvody.cz/nadrz/{slug}/`, where the slug is the station id without its source prefix. The page SHALL open with that station selected and its card shown, and SHALL have its own title and description built from the day's data.

#### Scenario: Station page
- **WHEN** a visitor opens https://stavvody.cz/nadrz/orlik/
- **THEN** the page title starts with "VD Orlík" and the card for VD Orlík is open

#### Scenario: Unknown page
- **WHEN** a visitor opens an address on the site that does not exist
- **THEN** a page "Stránka nenalezena" with a link to the map is shown, and it asks search engines not to index it

### Requirement: Every station page is linked
The HTML of the home page SHALL contain a link to every station page, so crawlers reach them without the sitemap. A plain click or tap on such a link SHALL open the station's card in place, without loading a new page.

#### Scenario: Crawler follows the list
- **WHEN** a client that does not run JavaScript fetches https://stavvody.cz/
- **THEN** the list row of VD Orlík is a link to /nadrz/orlik/, and so is every other shown station's row to its own page

### Requirement: Main heading
Every page SHALL have exactly one main heading (`h1`): the station's name while its card is open, otherwise the headline with the day's numbers. The headline SHALL look the same in both cases.

#### Scenario: Station page
- **WHEN** a search engine reads https://stavvody.cz/nadrz/orlik/
- **THEN** the only `h1` is "VD Orlík"

#### Scenario: Home page
- **WHEN** a search engine reads https://stavvody.cz/
- **THEN** the only `h1` is the headline with the day's numbers

### Requirement: Selection follows the address
Selecting a station SHALL replace the page address with that station's page without adding a history entry. A link of the form `?stanice={station id}` SHALL lead to that station's page.

#### Scenario: Select on the home page
- **WHEN** a visitor on the home page selects VD Lipno 1
- **THEN** the address becomes https://stavvody.cz/nadrz/lipno-1/

#### Scenario: Old shared link
- **WHEN** a visitor opens https://stavvody.cz/?stanice=pod-slezska-harta
- **THEN** the address becomes https://stavvody.cz/nadrz/slezska-harta/ and the card for Slezská Harta is open

### Requirement: Metadata and link previews
Titles SHALL use the words people search for: "stav vody", "hladina" and "naplnění" for reservoirs, "stav vody", "průtoky" and "hladiny" for rivers. Every page SHALL have a canonical address, a description, and link-preview tags (Open Graph and Twitter card) with a title, description and a 1200×630 share image. The river page SHALL have its own share image. The images MUST NOT suggest a day's state, because they are not updated daily.

#### Scenario: Shared on a social network
- **WHEN** a station page is shared on a site that reads Open Graph tags
- **THEN** the preview shows the station's title, the day's description and the share image

#### Scenario: River page shared
- **WHEN** https://stavvody.cz/reky/ is shared on a site that reads Open Graph tags
- **THEN** the preview shows the image with "Stav řek" and the rivers, not the one with the reservoirs

### Requirement: Structured data
The home page SHALL describe the site as a daily-updated `Dataset` and its FAQ as an `FAQPage`; each station page SHALL describe its station as a `Reservoir` with location and, when known, fill, level and measurement time. The river page SHALL describe its data as a `Dataset` that names ČHMÚ's open data and their CC BY 4.0 licence as its source, and says that it does not tell whether a river can be paddled. The markup MUST NOT claim a licence for the Povodí data.

#### Scenario: Station markup
- **WHEN** a search engine reads https://stavvody.cz/nadrz/orlik/
- **THEN** it finds a `Reservoir` named "VD Orlík" with its coordinates and the day's fill

#### Scenario: River markup
- **WHEN** a search engine reads https://stavvody.cz/reky/
- **THEN** it finds a `Dataset` "Stav vody na českých řekách" with the time of the last collection, based on ČHMÚ's open data under CC BY 4.0

### Requirement: Questions and answers
The home page SHALL include a "Časté otázky" section whose answers use the day's numbers, including how full the reservoirs are, which rated stations are lowest, and where the data comes from.

#### Scenario: Today's answer
- **WHEN** 42 of 117 stations have storage above 70 %
- **THEN** the answer to "Jak plné jsou dnes české přehrady?" states 42 of 117 and the build date

### Requirement: Crawler and AI files
The site SHALL serve `robots.txt` allowing all crawlers and naming the sitemap, `sitemap.xml` listing the home page, the methodology page and every station page with the build date, `llms.txt` describing the site and linking to its data, and `stav.md`, a daily plain-text summary of every station.

#### Scenario: Sitemap
- **WHEN** a crawler fetches https://stavvody.cz/sitemap.xml
- **THEN** it lists 1 + 1 + the number of shown stations addresses, each with the build date

#### Scenario: AI assistant reads the summary
- **WHEN** an AI tool fetches https://stavvody.cz/stav.md
- **THEN** it gets the day's headline, the measurement date, a row per station with status, fill and level, the sources and the note that the site is unofficial

### Requirement: Changes reported to search engines
After a deploy the site SHALL report the pages whose text changed since the previous deploy to a search engine that takes part in IndexNow: Seznam, or Bing when Seznam does not accept the report. A station page counts as changed when its title or description does. Pages that did not change MUST NOT be reported, and a failed report MUST NOT fail the deploy.

#### Scenario: Morning collection
- **WHEN** the site is deployed with new reservoir values and unchanged river values
- **THEN** the home page and the stations whose values changed are reported, and /reky/ is not

#### Scenario: Deploy without a change
- **WHEN** the site is deployed again with the same data and texts
- **THEN** nothing is reported

#### Scenario: No engine answers
- **WHEN** neither Seznam nor Bing accepts the report
- **THEN** the site stays published and the run shows a warning
