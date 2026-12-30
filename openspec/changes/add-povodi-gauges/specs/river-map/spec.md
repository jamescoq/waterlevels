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
