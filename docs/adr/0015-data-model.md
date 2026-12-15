# 0015. Data model

Status: accepted · 2026-12-13 (#85) · proposed 2026-12-10, amended 2026-12-13 to match the canvas build (#92) and the #83 and #84 reviews (#85), and 2026-12-15 for items a member hasn't seen (#127) · partly superseded by [0019](0019-item-notes-in-the-space-note.md) · 2026-12-14

Supersedes the per-item timer in [0008](0008-item-timers-and-recently-deleted.md).

## Context

Issue #23 creates the first Postgres schema in Supabase (ADR 0001), with data stored server-first (ADR 0011). Earlier ADRs fix some of its shape: items store links and metadata only (ADR 0005), capacity is a count of items that includes those on the in-progress shelf (ADR 0016), items expire and wait 30 days in Recently Deleted (ADR 0008), and progress is kept per member (ADR 0009).

The team agreed on these points on 2026-12-10:

- Timers are per member. An item can expire for one member of a shared space and stay for the others.
- Recently Deleted is per member, so finishing, releasing or expiring an item hides it only for that person.
- Item notes are personal.
- When an account is deleted, items that user added to shared spaces stay and show as added by a deleted user.
- Feeds are owned by the user who adds them.
- Invites are by link only, single use, expire after 7 days, and only the space owner can create them. Email invites are deferred.
- A space is personal or shared, chosen when it is created. Only shared spaces take invites.
- Deleting a space soft-deletes it for 30 days, so its items can still be restored.
- When an owner leaves or deletes their account, ownership passes to the member who joined earliest.
- A new member sees every item already in the space. Their timer for an item starts the first time it is shown to them.

## Options considered

- **Timer and deletion on the item, or on the member's state.** On the item, one member's choices would remove the item for everyone, which breaks SHR-3. Chosen: on the member's state.
- **A separate `item_notes` table, or a column.** Chosen: a `note` column on the member's state.
- **The stop point in the item note, or beside it.** One field lets "where I stopped" overwrite why the item was saved, and the canvas build shows them apart. Chosen: a separate `stop_point`, held only while the item is on the shelf (amended 2026-12-13).
- **A placeholder "deleted user" account, or a null `added_by`.** A placeholder needs a fake row in `auth.users`. Chosen: `added_by` becomes null, and the UI shows "Deleted user".
- **On leaving a space, keep `added_by` or clear it.** Clearing it treats a member who left like a deleted account, though their account still exists and they may be invited back. Chosen: keep it. Remaining members can no longer read the profile of someone who left, so the UI shows "Former member" and the name stays private (decided 2026-12-13, #85).
- **Invites by link, by email, or both (SHR-1).** Email needs a sending provider and a server function (ADR 0014). Chosen: links only for now.
- **Single-use or reusable invite links.** A reusable link lets anyone it is forwarded to join. Chosen: single use, so each person gets their own link.
- **A space's kind fixed at creation, or turning shared on first invite.** Turning shared would move its items out of the personal limit without warning. Chosen: fixed at creation.
- **`spaces.owner_id`, or the owner role in `space_members`.** Two places would have to agree. Chosen: `space_members.role` only, with at most one owner per space.

## Decision

The shared part of an item, its link and metadata, lives in `items`. Everything about one person's relationship with an item lives in `member_item_state`. Personal and shared spaces use the same tables; a personal space has exactly one member.

### Tables

| Table               | Holds                                | Key columns                                                                                                                                                                               | Access (RLS)                                                                                                                                                   |
| ------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`          | Per-user settings                    | `id` (= `auth.users.id`), `display_name`, `time_zone`, `photo_path`, `cover_path`, `notify_expiring`, `notify_shelf`, `notify_let_go`                                                     | Read: self and co-members. Write: self                                                                                                                         |
| `spaces`            | Spaces                               | `id`, `kind` (personal, shared), `name`, `colour` (ADR 0017), `created_at`, `deleted_at`                                                                                                  | Read: members. Create: `create_space`. Rename: owner. Delete: `delete_space`                                                                                   |
| `space_members`     | Who belongs to a space               | `space_id`, `user_id`, `role` (owner, member), `joined_at`, `last_opened_at`                                                                                                              | Read: co-members. Join: `accept_invite`. Leave: self. Remove: owner                                                                                            |
| `items`             | A link saved to a space              | `id`, `space_id`, `url`, `normalized_url`, `title`, `thumbnail_url`, `source`, `kind`, `meta`, `excerpt`, `added_by` (null when deleted), `created_at`, `gone_at`                         | Read: members. Add and update: lifecycle functions only                                                                                                        |
| `member_item_state` | One member's progress on one item    | `item_id` + `user_id` (key), `status`, `note`, `stop_point`, `expires_at`, `opened_at`, `deleted_at`, `deleted_reason`, `swap_bonus_used`, `not_finished_bonus_used`, `restore_days_used` | Read: own rows. Edit `note`: own rows. Other changes: lifecycle functions only                                                                                 |
| `space_notes`       | One running note per space           | `space_id` (key), `body`, `version`, `updated_by`, `updated_at`                                                                                                                           | Members; updates check `version` (ADR 0012)                                                                                                                    |
| `space_recordings`  | Audio in a space note                | `id`, `space_id`, `recorded_by`, `storage_path`, `duration_ms`, `created_at`                                                                                                              | Read, add: members. Delete: by deleting the audio file (recorder or owner)                                                                                     |
| `feeds`             | A user's RSS or Atom subscription    | `id`, `user_id`, `space_id`, `url`, `title`, `post_cap`, `created_at`                                                                                                                     | Own rows only; `space_id` must be a space the user is a member of and not deleted; `post_cap` at most `feed_post_cap`. Removed when the user leaves that space |
| `feed_entries`      | The queue of unseen posts (ADR 0010) | `id`, `feed_id`, `guid`, `url`, `title`, `published_at`, `item_id`, `delivered_at` (kept when the item is deleted, so a post is never refilled)                                           | Read: the feed's owner. Writes: server jobs only                                                                                                               |
| `space_invites`     | A pending invite link to a space     | `id`, `space_id`, `created_by`, `token_hash`, `expires_at`, `revoked_at`, `accepted_by`, `accepted_at`                                                                                    | Read, create, revoke: owner. Accept: `accept_invite` function only                                                                                             |

- `status` is one of unopened, read later, in progress or finished. Unopened means the item is in the deck (the front end's "waiting"), including after a swap or restore; read later is unused since DECK-3 was retired. `deleted_reason` is one of finished, released, expired or space deleted.
- `items.kind` is video, visual, audio or article; `meta` is the length or size as the source gives it, such as "12 min".
- `unique (space_id, normalized_url)` stops the same link being saved twice in one space (CAP-4). `unique (feed_id, guid)` stops a post being queued twice.
- Audio files sit in a private Storage bucket at `{space_id}/{recording_id}`, with Storage policies that match `space_recordings`. Profile photos and covers sit in a private `profile-images` bucket at `{user_id}/…`, readable by the user and their co-members.
- A partial unique index allows one owner per space. Personal spaces can't have a second member or an invite.
- Every table has RLS enabled. Membership checks go through `security definer` functions such as `is_space_member(space_id)`, so `space_members` policies don't query themselves recursively.
- Limits the PRD still marks \[TBD\] (timer length, capacity, shelf size, feed cap) are stored as configuration, not hard-coded in check constraints. They are kept in days, the unit `src/features/items/rules.ts` uses, so the database and the card agree to the day.

### Lifecycle rules

- **First view:** a member's `member_item_state` row is created the first time an item is shown to them, with `expires_at` set from the timer. Until then the item has no timer for that member.
- **Save:** the item is inserted, or reused if its link is already in the space, together with the saver's `member_item_state` row. Its `expires_at` is set from the timer, and a note given at capture goes in `note`. Saving an item the member had finished, released or let expire is a revisit: their row leaves Recently Deleted, the timer restarts, `status` returns to unopened, the stop point, both bonuses and the restore allowance reset (ADR 0018), and the existing note is kept unless a new one is given. A revisit counts against capacity like a new save, and the save reports it as revisited (decided 2026-12-11, #28). Saving a link the member already holds changes only the note: a non-blank note replaces theirs, and the save reports it as already saved (#98).
- **Swipe right:** nothing is stored; the card moves to the back of the deck for this pass and `expires_at` is unchanged.
- **Not finished** (`mark_item_not_finished`): `status` becomes in progress and `stop_point` holds where the member stopped. `expires_at` moves 30 days later the first time only. The shelf holds 8 items per member per space.
- **Swap** (`set_item_back`): the item leaves the shelf for the deck and gets 15 days the first time only.
- **Finish, release or expire** (`finish_item`, `release_item`, the daily job): set `deleted_at` and `deleted_reason` on the member's row only, and clear `stop_point`.
- **Restore** (`restore_item`): clears them, back into the deck, if the space still exists and has a free slot. A released or finished item keeps its timer; an expired one spends 7 or 14 days from a 14-day allowance (ADR 0018).
- **Capacity and shelf:** personal capacity and the shelf are counted from the member's rows where `deleted_at` is null. A shared space's capacity counts each item that at least one member still holds, a row with `deleted_at` null (decided 2026-12-11, #28). Save, restore and RSS refill go through database functions that check the limit, so the client cannot skip the check.
- **Daily jobs** (ADR 0014), run per user time zone: expire unopened rows past `expires_at`; permanently delete rows 30 days after `deleted_at`; delete items that every current member has permanently removed; permanently delete spaces 30 days after `deleted_at`, along with their audio files; skip feeds routed into deleted spaces; delete audio files left without a recording row, through the Storage API.
- **Account deletion:** cascades from `auth.users` to the user's profile, memberships, member rows and feeds. `items.added_by` becomes null. The user's personal spaces are deleted at once.
- **Member leaves:** a trigger on `space_members` removes the member's rows for the space's items and their feeds routed into it. The items they added stay (SHR-4), with `added_by` unchanged. Profiles are readable only by co-members, so the UI shows "Former member" for an `added_by` whose profile it can't read.
- **Owner leaves:** a trigger on `space_members` passes the owner role to the member who joined earliest. If no members remain, the space is soft-deleted.
- **Deleting a space:** the owner calls `delete_space`, which sets `deleted_at` to the current time; clients can't write it, so it can't be backdated (#85). Members' active rows move to Recently Deleted with reason space deleted. Their items can't be restored while the space is deleted.

### Invites

- Only the space owner creates an invite. Commons generates a random token, shows it once inside the link, and stores only its hash, so a database leak exposes no usable links.
- An invite expires 7 days after it is created. The owner can revoke it before then.
- An invite is single use. Accepting it sets `accepted_by` and `accepted_at`, and the same link can't be used again.
- The invitee signs in or creates an account, sees which space and owner the invite is from, and accepts explicitly.
- Accepting goes through one `security definer` function, `accept_invite(token)`. It checks the hash, expiry, revocation and prior use, then adds a `space_members` row. `preview_invite(token)` runs the same checks and returns the space and owner names. Invitees have no direct access to `space_invites`, so invites can't be listed or guessed.
- Every failure (unknown, expired, revoked or used link) returns the same error, so the response reveals nothing about which links exist.
- The daily job deletes invites that expired or were accepted more than 30 days ago.

## Open questions

Each one holds back only the migration it affects.

1. **A personal library and tags.** The team suggested that an item expiring for one member of a shared space could go to their library, tagged with the shared space. Neither concept is in the PRD yet; it needs a user story first.
2. **Removing an item for everyone.** Releasing is now personal. Can an owner remove an item from a shared space for all members?
3. **A deleted user's recordings in shared space notes.** Kept for the space (SHR-4), or deleted (privacy)? `recorded_by` becomes null either way.
4. **Member limit.** Is there a maximum number of members in a shared space? If so, `accept_invite` checks it.

## Consequences

- ADR 0008 is superseded where it puts the timer on the item: timers are per member. Its server jobs, 30-day Recently Deleted and timer rules still stand.
- The deck query left-joins `items` with the signed-in member's `member_item_state` rows, because a member has no row for an item they haven't seen yet.
- An item a member hasn't seen is waiting for them. Its timer starts when it reached their deck: the later of when it was saved and when they joined the space. The first lifecycle function they call creates their row with that timer (`list_items`, `private.ensure_member_state`).
- In a shared space, an item takes a slot while any member holds it or hasn't seen it yet.
- Because a missing row means "not seen yet", the daily jobs (#50) must not leave an item with a missing row for a member who has dealt with it. Expiry gives an unseen item past its timer an expired row. Permanent deletion deletes a member's row only together with the item, once no member holds it; until then the row stays and `list_items` leaves it out.
- Each table gets a Zod schema, and Supabase repositories parse rows with it.
- Policy tests need local Supabase with at least two users, and CI needs a Supabase step (ADR 0001, step 5).
- One item row can outlive its saver, so the daily job must clean up items with no member rows left.
