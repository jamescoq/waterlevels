# Spec Delta

## ADDED Requirements

### Requirement: Closing the card
The card SHALL start with "← Zpět na seznam". Closing the card SHALL change the address back to the home page without adding an entry to the browser's history, and the page's title and canonical address with it, and the headline of the home page SHALL be the page's main heading again.

#### Scenario: Close
- **WHEN** a visitor on https://stavvody.cz/nadrz/orlik/ activates "← Zpět na seznam"
- **THEN** the list is shown and the address is https://stavvody.cz/
