# 0016. Count in-progress items toward capacity

Status: accepted · 2026-12-10

Supersedes [0007](0007-capacity-in-item-counts.md).

## Context

ADR 0007 made capacity a count of items, with an in-progress shelf of about three per space. It didn't say whether shelf items take up slots. The PRD now gives each space an eight-slot shelf, with a swap when it is full (LIFE-3). The design canvas counts shelf items in the slots a user sees.

## Decision

Capacity is a count of items. Personal spaces share one limit, and each shared space has its own. Each space's in-progress shelf holds eight items, and those items count toward capacity, as well as items waiting in the deck.

## Consequences

- Slots free up only when an item is finished, released or expires. Opening an item does not free one.
- The slot counts shown in spaces, the save sheet and settings add waiting and in-progress items together.
- Every save, restore and RSS refill must still check capacity.
- Audio notes may need a separate storage quota if hosting costs grow.
