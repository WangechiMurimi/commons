# Architecture Decision Records

Each file records one decision: context, decision and consequences. New decisions take the next number. A changed decision gets a new ADR that supersedes the old one, and the old one's status changes to superseded.

| ADR                                                   | Decision                                                            | Status                    |
| ----------------------------------------------------- | ------------------------------------------------------------------- | ------------------------- |
| [0001](0001-add-local-supabase-when-needed.md)        | Add local Supabase when needed                                      | Accepted                  |
| [0002](0002-claude-code-permissions.md)               | Claude Code permissions: allowlist + deny + sandbox                 | Accepted                  |
| [0003](0003-auth-methods.md)                          | Auth methods: email and password, Google                            | Accepted                  |
| [0004](0004-installable-web-app.md)                   | Build Commons as an installable web app                             | Accepted                  |
| [0005](0005-links-and-official-embeds.md)             | Store links and metadata only; show content through official embeds | Accepted                  |
| [0006](0006-capture-share-target-and-ios-shortcut.md) | Capture through Android share target and an iOS Shortcut            | Accepted                  |
| [0007](0007-capacity-in-item-counts.md)               | Measure capacity in item counts                                     | Superseded by 0016        |
| [0008](0008-item-timers-and-recently-deleted.md)      | Per-item timers and a 30-day Recently Deleted, run by server jobs   | Partly superseded by 0015 |
| [0009](0009-per-member-item-state.md)                 | Keep item progress per member, not per item                         | Accepted                  |
| [0010](0010-rss-per-feed-queue.md)                    | Cap RSS feeds with a per-feed queue                                 | Accepted                  |
| [0011](0011-server-first-storage.md)                  | Store data on the server, not device-first                          | Accepted                  |
| [0012](0012-shared-space-sync.md)                     | Sync shared spaces by polling first, real-time later                | Accepted                  |
| [0013](0013-load-embeds-on-tap.md)                    | Load embeds only on tap                                             | Proposed                  |
| [0014](0014-server-side-runtime.md)                   | Server-side runtime for endpoints, fetching and jobs                | Accepted                  |
| [0015](0015-data-model.md)                            | Data model: shared items, per-member state                          | Partly superseded by 0019 |
| [0016](0016-capacity-counts-in-progress-items.md)     | Count in-progress items toward capacity                             | Accepted                  |
| [0017](0017-space-colours.md)                         | Give each space a colour from a fixed palette                       | Accepted                  |
| [0018](0018-restoring-expired-items.md)               | Give restored expired items a short, limited extension              | Accepted                  |
| [0019](0019-item-notes-in-the-space-note.md)          | Item notes live in the space note; no audio                         | Accepted                  |
