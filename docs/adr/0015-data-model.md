# 0015. Data model

Status: proposed · 2026-12-10

## Context

Issue #23 creates the first Postgres schema in Supabase (ADR 0001), with data stored server-first (ADR 0011). Earlier ADRs fix some of its shape: items store links and metadata only (ADR 0005), capacity is a count of items (ADR 0007), items expire and wait 30 days in Recently Deleted (ADR 0008), and progress is kept per member (ADR 0009).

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
- **A separate `item_notes` table, or a column.** LIFE-3 saves the stop point as the item note, so they are one field. Chosen: one `note` column on the member's state.
- **A placeholder "deleted user" account, or a null `added_by`.** A placeholder needs a fake row in `auth.users`. Chosen: `added_by` becomes null, and the UI shows "Deleted user".
- **Invites by link, by email, or both (SHR-1).** Email needs a sending provider and a server function (ADR 0014). Chosen: links only for now.
- **Single-use or reusable invite links.** A reusable link lets anyone it is forwarded to join. Chosen: single use, so each person gets their own link.
- **A space's kind fixed at creation, or turning shared on first invite.** Turning shared would move its items out of the personal limit without warning. Chosen: fixed at creation.
- **`spaces.owner_id`, or the owner role in `space_members`.** Two places would have to agree. Chosen: `space_members.role` only, with at most one owner per space.

## Decision

The shared part of an item, its link and metadata, lives in `items`. Everything about one person's relationship with an item lives in `member_item_state`. Personal and shared spaces use the same tables; a personal space has exactly one member.

### Tables

| Table               | Holds                                | Key columns                                                                                                                                     | Access (RLS)                                                                                               |
| ------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `profiles`          | Per-user settings                    | `id` (= `auth.users.id`), `display_name`, `time_zone`                                                                                           | Read: self and co-members. Write: self                                                                     |
| `spaces`            | Spaces                               | `id`, `kind` (personal, shared), `name`, `created_at`, `deleted_at`                                                                             | Read: members. Create: `create_space` function. Rename, delete: owner                                      |
| `space_members`     | Who belongs to a space               | `space_id`, `user_id`, `role` (owner, member), `joined_at`, `last_opened_at`                                                                    | Read: co-members. Join: `accept_invite`. Leave: self. Remove: owner                                        |
| `items`             | A link saved to a space              | `id`, `space_id`, `url`, `normalized_url`, `title`, `thumbnail_url`, `source`, `added_by` (null when deleted), `created_at`, `gone_at`          | Read: members. Add and update: lifecycle functions only                                                    |
| `member_item_state` | One member's progress on one item    | `item_id` + `user_id` (key), `status`, `read_later_passes`, `note`, `expires_at`, `opened_at`, `deleted_at`, `deleted_reason`                   | Read: own rows. Edit `note`: own rows. Other changes: lifecycle functions only                             |
| `space_notes`       | One running note per space           | `space_id` (key), `body`, `version`, `updated_by`, `updated_at`                                                                                 | Members; updates check `version` (ADR 0012)                                                                |
| `space_recordings`  | Audio in a space note                | `id`, `space_id`, `recorded_by`, `storage_path`, `duration_ms`, `created_at`                                                                    | Read, add: members. Delete: recorder or owner                                                              |
| `feeds`             | A user's RSS or Atom subscription    | `id`, `user_id`, `space_id`, `url`, `title`, `post_cap`, `created_at`                                                                           | Own rows only; `space_id` must be a space the user is a member of. Removed when the user leaves that space |
| `feed_entries`      | The queue of unseen posts (ADR 0010) | `id`, `feed_id`, `guid`, `url`, `title`, `published_at`, `item_id`, `delivered_at` (kept when the item is deleted, so a post is never refilled) | Read: the feed's owner. Writes: server jobs only                                                           |
| `space_invites`     | A pending invite link to a space     | `id`, `space_id`, `created_by`, `token_hash`, `expires_at`, `revoked_at`, `accepted_by`, `accepted_at`                                          | Read, create, revoke: owner. Accept: `accept_invite` function only                                         |

- `status` is one of unopened, read later, in progress or finished. `deleted_reason` is one of finished, released, expired or space deleted.
- `unique (space_id, normalized_url)` stops the same link being saved twice in one space (CAP-4). `unique (feed_id, guid)` stops a post being queued twice.
- Audio files sit in a private Storage bucket at `{space_id}/{recording_id}`, with Storage policies that match `space_recordings`.
- A partial unique index allows one owner per space. Personal spaces can't have a second member or an invite.
- Every table has RLS enabled. Membership checks go through `security definer` functions such as `is_space_member(space_id)`, so `space_members` policies don't query themselves recursively.
- Limits the PRD still marks \[TBD\] (timer length, capacity, shelf size, feed cap) are stored as configuration, not hard-coded in check constraints.

### Lifecycle rules

- **First view:** a member's `member_item_state` row is created the first time an item is shown to them, with `expires_at` set from the timer. Until then the item has no timer for that member.
- **Save:** the item is inserted, or reused if its link is already in the space, together with the saver's `member_item_state` row. Its `expires_at` is set from the timer, and a note given at capture goes in `note`. Saving an item the member had finished, released or let expire is a revisit: their row leaves Recently Deleted, the timer restarts, `status` returns to unopened, `read_later_passes` returns to 0, and the existing note is kept unless a new one is given. A revisit counts against capacity like a new save, and the save reports it as revisited (decided 2026-12-11, #28).
- **Swipe right:** `read_later_passes` goes up by one and `expires_at` is unchanged.
- **Not finished:** `status` becomes in progress, `note` holds the stop point, and `expires_at` moves one month later.
- **Finish, release or expire:** set `deleted_at` and `deleted_reason` on the member's row only. Restoring clears them.
- **Capacity and shelf:** personal capacity and the shelf are counted from the member's rows where `deleted_at` is null. A shared space's capacity counts each item that at least one member still holds, a row with `deleted_at` null (decided 2026-12-11, #28). Save, restore and RSS refill go through database functions that check the limit, so the client cannot skip the check.
- **Daily jobs** (ADR 0014), run per user time zone: expire unopened rows past `expires_at`; permanently delete rows 30 days after `deleted_at`; delete items that every current member has permanently removed; permanently delete spaces 30 days after `deleted_at`, along with their audio files.
- **Account deletion:** cascades from `auth.users` to the user's profile, memberships, member rows and feeds. `items.added_by` becomes null. The user's personal spaces are deleted at once.
- **Owner leaves:** a trigger on `space_members` passes the owner role to the member who joined earliest. If no members remain, the space is soft-deleted.
- **Deleting a space:** the owner sets `deleted_at`. Members' active rows move to Recently Deleted with reason space deleted. Restoring any item clears `deleted_at` on the space.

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

- When this is accepted, ADR 0008 is superseded where it puts the timer on the item: timers are per member.
- The deck query left-joins `items` with the signed-in member's `member_item_state` rows, because a member has no row for an item they haven't seen yet.
- Each table gets a Zod schema, and Supabase repositories parse rows with it.
- Policy tests need local Supabase with at least two users, and CI needs a Supabase step (ADR 0001, step 5).
- One item row can outlive its saver, so the daily job must clean up items with no member rows left.
