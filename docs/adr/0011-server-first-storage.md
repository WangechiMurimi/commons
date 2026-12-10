# 0011. Store data on the server, not device-first

Status: accepted · 2026-12-10 (proposed 2026-12-06)

## Context

Local-first storage would keep reading history off the server. But timers (ADR 0008), shared spaces and push notifications all need a server that knows the user's items.

## Options considered

- Server-first storage.
- Device-first storage with optional sync.

## Decision

Server-first. Keep stored data to links, metadata and notes, and let users delete their account and data.

## Consequences

- Expiry, sharing and notifications work across devices.
- Commons holds users' saving history, so privacy depends on access policies and data minimisation.
- Offline use is limited to what the service worker caches.
