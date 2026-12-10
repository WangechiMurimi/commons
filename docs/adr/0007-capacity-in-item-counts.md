# 0007. Measure capacity in item counts

Status: superseded by [0016](0016-capacity-counts-in-progress-items.md) · 2026-12-10

## Context

Limited space makes users work through what they have. Because items are links, storage size would never limit saving and would only limit audio notes.

## Decision

Capacity is a count of items. Personal spaces share one limit, each shared space has its own, and each space's in-progress shelf holds about three items.

## Consequences

- The limit matches what users experience: a number of slots.
- Every save, restore and RSS refill must check capacity.
- Audio notes may need a separate storage quota if hosting costs grow.
