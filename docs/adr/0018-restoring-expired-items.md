# 0018. Give restored expired items a short, limited extension

Status: accepted · 2026-12-11

## Context

ADR 0008 moves unopened items to Recently Deleted when their timer runs out, and LIFE-4 lets users restore items for 30 days. Neither says what timer a restored expired item gets. If it keeps its old expiry, it expires again straight away. If it gets a fresh full timer, it can be restored every time it expires and never really leaves, which works against a finite feed.

## Decision

Restoring an expired item offers two choices: restore for 7 days, or restore for 2 weeks. Each item has 14 days of restore time in total: the 7-day option can be used twice, or the 2-week option once. Once that time is used, an expired item can't be restored and is deleted for good after its 30 days in Recently Deleted.

Restoring a released or finished item is unchanged: it keeps its timer.

## Options considered

- **Keep the old expiry.** The item expires again on the next daily job, so restore does nothing.
- **A fresh full timer.** Matches saving an expired link again (ADR 0015), but lets an item be kept forever by restoring it.
- **A short, limited extension.** Chosen: a second chance that runs out.

## Consequences

- `member_item_state` (ADR 0015) gains `restore_days_used`, from 0 to 14, per member. The in-memory model calls it `restoreDaysUsed`.
- The restore function checks the remaining days as well as capacity (ADR 0016).
- Let go shows the choices that remain for each expired item, and says when none are left.
- Saving the same link again after it expired still starts a fresh timer and a fresh allowance (ADR 0015).
