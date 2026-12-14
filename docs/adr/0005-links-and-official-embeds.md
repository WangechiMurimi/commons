# 0005. Store links and metadata only; show content through official embeds

Status: accepted · 2026-12-06 · amended 2026-12-14 (#34)

The player frame is not taken from oEmbed: Commons builds its URL from a provider id it parses and checks against a strict pattern, on exact provider hosts only. oEmbed is used only for metadata (#33). The rest of this decision stands.

## Context

Commons does not host content. Users need to watch, listen and read inside Commons without being sent back to the platform's feed.

## Decision

Each item stores its URL, title, thumbnail URL, source and the user's notes. Content is shown through the platform's official embed player, with an Open Graph link card as fallback (amended 2026-12-14).

## Consequences

- Storage stays small, and Commons avoids copyright and hosting risk.
- Only public content can be embedded; private posts and paywalled articles show as link cards.
- Content deleted at the source disappears from Commons, which needs a "gone" state.
- Embeds load platform scripts, which affects privacy (see ADR 0013).
