# 0012. Sync shared spaces by polling first, real-time later

Status: proposed · 2026-12-06

## Context

Members of a shared space need to see each other's additions. Two people may edit the space note at once.

## Options considered

- Polling on open and at an interval.
- Real-time updates with WebSockets.
- Collaborative editing with a CRDT library such as Yjs.

## Decision

Poll when a space opens and every 30 seconds while it is open. Save space-note edits with a version check, and warn on conflict. Move to a CRDT if co-editing turns out to be common.

## Consequences

- Simple to build and test for the first shared-space release.
- Updates appear within seconds, not instantly.
- Moving to a CRDT later means migrating the space note format.
