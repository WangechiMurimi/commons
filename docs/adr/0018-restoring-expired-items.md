# 0018. Give restored expired items a short, limited extension

Status: accepted · 2026-12-11

## Context

ADR 0008 moves unopened items to Recently Deleted when their timer runs out, and LIFE-4 lets users restore items for 30 days. Neither says what timer a restored expired item gets. If it keeps its old expiry, it expires again straight away. If it gets a fresh full timer, it can be restored every time it expires and never really leaves, which works against a finite feed.

## Decision

Restoring an expired item offers two choices: restore for 7 days, or restore for 2 weeks. Each item has 14 days of restore time in total: the 7-day option can be used twice, or the 2-week option once. When an item expires with no restore time left, it is deleted for good straight away, since it could only sit in Recently Deleted with nothing to do.

Saving the same link again afterwards is the user's choice: it starts a new item with a fresh timer and allowance (ADR 0015). Commons doesn't police what people save.

Restoring a released or finished item is unchanged: it keeps its timer.

## Options considered

- **Keep the old expiry.** The item expires again on the next daily job, so restore does nothing.
- **A fresh full timer.** Matches saving an expired link again (ADR 0015), but lets an item be kept forever by restoring it.
- **A short, limited extension.** Chosen: a second chance that runs out.

## Consequences

- `member_item_state` (ADR 0015) gains `restore_days_used`, from 0 to 14, per member. The in-memory model calls it `restoreDaysUsed`.
- The restore function checks the remaining days as well as capacity (ADR 0016).
- The daily expiry job deletes rows with no restore time left instead of moving them to Recently Deleted.
- Let go shows the choices that remain for each expired item.
