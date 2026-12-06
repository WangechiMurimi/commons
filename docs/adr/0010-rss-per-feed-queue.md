# 0010. Cap RSS feeds with a per-feed queue

Status: accepted · 2026-12-06

## Context

RSS is a secondary source. A feed that keeps publishing would fill a space within days.

## Decision

Each feed shows up to a set number of posts (for example 5). Commons keeps a queue of unseen posts per feed and fills a slot when the user finishes or releases a post. Posts already seen are never refilled.

## Consequences

- Feeds can't flood a space.
- Feeds list only recent posts, so older posts can drop off before the user reaches them.
- A buffer of older posts is an open question for later.
