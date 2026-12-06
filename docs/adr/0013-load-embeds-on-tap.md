# 0013. Load embeds only on tap

Status: proposed · 2026-12-06

## Context

Official embeds load the platform's scripts and cookies as soon as they render. Commons aims to give users control, and a deck of embeds would load many trackers at once.

## Options considered

- Load every embed on render.
- Show a thumbnail and load the embed on tap.

## Decision

Show the stored thumbnail and title, and load the embed in a sandboxed iframe only when the user taps it.

## Consequences

- Fewer trackers and faster deck loading.
- One extra tap before content plays.
- Thumbnails must be stored at save time, which ADR 0005 already covers.
