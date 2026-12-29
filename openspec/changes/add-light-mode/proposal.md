# Proposal: a light mode and a prominent switch between the maps

Status: approved by the owner on 2026-12-29 ("Pruh nahoře", with mock-ups of both pages and the phone).

## Why

The site is dark only, which is hard to read in sunlight and foreign on a device set to light. The switch between the reservoir map and the river map is a small pill beside the wordmark, so a visitor can miss that there is a second map.

## What Changes

- A strip across the page under the wordmark with both maps, what each shows ("naplnění 117 přehrad", "průtoky na 548 stanicích") and "Zobrazit →" at the other one. On phones two large buttons.
- A light mode of every page, the map and its relief included. The site follows the device; a button in the header changes the mode and the browser remembers a choice that differs from the device.
- The methodology says what is remembered.

Out of scope: other colour themes, new meanings of colours, the picture for social networks.

## Capabilities

### New Capabilities
- `light-mode`

### Modified Capabilities
- `river-map`: the switch between the maps
- `visit-statistics`: what the methodology says about storage
