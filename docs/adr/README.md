# Architecture Decision Records

Each file records one decision: context, decision and consequences. New decisions take the next number. A changed decision gets a new ADR that supersedes the old one, and the old one's status changes to superseded.

| ADR                                                   | Decision                                                            | Status   |
| ----------------------------------------------------- | ------------------------------------------------------------------- | -------- |
| [0001](0001-add-local-supabase-when-needed.md)        | Add local Supabase when needed                                      | Accepted |
| [0002](0002-claude-code-permissions.md)               | Claude Code permissions: allowlist, deny, sandbox                   | Accepted |
| [0003](0003-server-side-ingestion.md)                 | Server-side ingestion                                               | Proposed |
| [0004](0004-data-model-and-auth.md)                   | Data model and auth                                                 | Proposed |
| [0005](0005-auth-methods.md)                          | Auth methods: email and password, Google                            | Accepted |
| [0006](0006-installable-web-app.md)                   | Build Commons as an installable web app                             | Accepted |
| [0007](0007-links-and-official-embeds.md)             | Store links and metadata only; show content through official embeds | Accepted |
| [0006](0006-capture-share-target-and-ios-shortcut.md) | Capture through Android share target and an iOS Shortcut            | Accepted |
| [0009](0009-capacity-in-item-counts.md)               | Measure capacity in item counts                                     | Accepted |
| [0010](0010-item-timers-and-recently-deleted.md)      | Per-item timers and a 30-day Recently Deleted, run by server jobs   | Accepted |
| [0011](0011-per-member-item-state.md)                 | Keep item progress per member, not per item                         | Accepted |
| [0012](0012-rss-per-feed-queue.md)                    | Cap RSS feeds with a per-feed queue                                 | Accepted |
| [0013](0013-server-first-storage.md)                  | Store data on the server, not device-first                          | Proposed |
| [0014](0014-shared-space-sync.md)                     | Sync shared spaces by polling first, real-time later                | Proposed |
| [0015](0015-load-embeds-on-tap.md)                    | Load embeds only on tap                                             | Proposed |
