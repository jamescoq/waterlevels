# Spec Delta

## ADDED Requirements

### Requirement: Source of each flow
A card SHALL name the source of its flow, ČHMÚ or the Povodí by name, with "data bez záruky, neověřená", and link to the gauge's page at that source. A flood stage SHALL name whose limits it uses. The licence CC BY 4.0 MUST be stated for ČHMÚ's data only. The page SHALL say that it is not a service of ČHMÚ or a Povodí.

#### Scenario: Povodí gauge
- **WHEN** a visitor opens Otava – Topělec
- **THEN** the card says "Zdroj: Povodí Vltavy, data bez záruky, neověřená" and links "Aktuální stav na webu Povodí Vltavy"

### Requirement: Methodology of the Povodí gauges
The methodology SHALL say which gauges come from the Povodí, that ČHMÚ has priority, how the estimate is made and that it agrees with the detailed comparison on about 93 % of days, and why the outflows of the Vltava cascade are missing.

#### Scenario: Visitor misses Orlík
- **WHEN** a visitor reads the methodology
- **THEN** it says that plants release water for part of the day and one daily reading would mislead
