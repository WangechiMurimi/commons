# 0009. Keep item progress per member, not per item

Status: accepted · 2026-12-06

## Context

In a shared space, finishing an item should hide it for that person only. When someone leaves a space, the items they added stay.

## Decision

Store item status (unopened, read later, in progress, finished), read-later pass count and stop point in a separate member–item record, not on the item itself.

## Consequences

- Personal and shared spaces use the same model; a personal space has one member.
- Capacity rules for partly finished shared items are still open.
- Queries for the deck join items with the member's state.
