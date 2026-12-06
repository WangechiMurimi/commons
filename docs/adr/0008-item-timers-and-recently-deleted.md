# 0008. Per-item timers and a 30-day Recently Deleted, run by server jobs

Status: accepted · 2026-12-06

## Context

Commons retains content temporarily. Items must expire without the app being open.

## Decision

Each item gets an expiry date when saved. Scheduled server jobs move expired, unopened items to Recently Deleted and permanently delete them 30 days later. Swiping right does not change the timer; marking an item not finished adds one month.

## Consequences

- Expiry happens reliably, whatever the device.
- Jobs must respect each user's time zone.
- Time-based logic needs tests with a mocked clock.
