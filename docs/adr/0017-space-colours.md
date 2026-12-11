# 0017. Give each space a colour from a fixed palette

Status: accepted · 2026-12-10

## Context

The design canvas gives every space a colour, shown as a swatch in the space list, the save sheet and Manage spaces. A free colour picker would let users choose colours that clash with the palette or fail contrast checks.

## Decision

Each space stores one of six named colours from the design canvas: sage, sand, mist, heather, clay and straw. The database stores the name, not a hex value, in a `colour` column on the spaces table from ADR 0015 (data model); `src/index.css` maps each name to a `--space-*` token.

## Consequences

- The palette can be retuned, for example for dark mode, without migrating data.
- Adding a colour means a schema change and a new token.
- Colour is decoration only. A space is always identified by its name, so no information depends on telling colours apart.
