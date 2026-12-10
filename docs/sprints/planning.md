# Sprint planning

Sprints map to GitHub milestones. Screens come from the design canvas, named by file (for example `Main.dc.html`).

---

# Sprint 1 planning

## Sprint goal

Users can sign in, create spaces with a written note, and save a link into a space from the save sheet, inside a responsive app shell.

## Dates

- Start: 2026-12-03
- End: 2026-12-08

## Roles (rotate each sprint)

- Product Owner: TBD
- Scrum Master: TBD

## Selected issues

| Issue | Title                                              | Estimate | Owner |
| ----- | -------------------------------------------------- | -------- | ----- |
| #21   | [E1] Foundation and authentication (epic)          | --       | TBD   |
| #22   | [F-1] Project scaffolding and CI/CD                | S        | TBD   |
| #23   | [F-2] Database schema and access policies          | M        | TBD   |
| #24   | [F-3] Authentication, onboarding and account prefs | L        | TBD   |
| #25   | [F-4] Installable web app                          | S        | TBD   |
| #26   | [F-5] Initial application layout                   | M        | TBD   |
| #28   | [C-1] Save endpoint and item creation              | M        | TBD   |
| #29   | [C-2] Save sheet UI                                | M        | TBD   |
| #36   | [E3] Spaces and notes (epic)                       | --       | TBD   |
| #37   | [S-1] Space management                             | M        | TBD   |
| #38   | [S-2] Written space note                           | S        | TBD   |
| #39   | [S-3] Audio recordings in space notes              | M        | TBD   |
| #40   | [S-4] Item notes                                   | S        | TBD   |
| #41   | [S-5] Responsive workspace                         | M        | TBD   |

## Not in this sprint

- #27 [E2] Capture and content: share targets, embeds and removed-content detection come in Sprint 2.
- Card deck (#42) and lifecycle (#48): Sprint 2, once spaces and items exist.

## Definition of done

- Acceptance criteria in the issue are met.
- Tests pass in CI, and the PR is reviewed by the partner and merged.

---

# Sprint 2 planning

## Sprint goal

Users can work through a space as a card deck ordered by urgency, switch to a list view, and see items expire, finish or move to the in-progress shelf, and they can capture from Android, iOS and desktop.

## Dates

- Start: 2026-12-09
- End: 2026-12-11

## Roles (rotate each sprint)

- Product Owner: TBD
- Scrum Master: TBD

## Selected issues

| Issue | Title                                            | Estimate | Owner |
| ----- | ------------------------------------------------ | -------- | ----- |
| #27   | [E2] Capture and content (epic)                  | --       | TBD   |
| #30   | [C-3] Android share target                       | S        | TBD   |
| #31   | [C-4] iOS Shortcut                               | M        | TBD   |
| #32   | [C-5] Bookmarklet and paste-to-save              | S        | TBD   |
| #33   | [C-6] oEmbed resolution service                  | M        | TBD   |
| #34   | [C-7] Inline embed player and link card fallback | M        | TBD   |
| #35   | [C-8] Removed-content detection                  | M        | TBD   |
| #42   | [E4] Card deck (epic)                            | --       | TBD   |
| #43   | [D-1] Deck generation and urgency order          | M        | TBD   |
| #44   | [D-2] Card component and swipe interactions      | L        | TBD   |
| #45   | [D-3] Item state changes from deck actions       | M        | TBD   |
| #47   | [D-5] End-of-deck state                          | S        | TBD   |
| #81   | [D-6] Deck and list view switch                  | M        | TBD   |
| #48   | [E5] Item lifecycle and capacity (epic)          | --       | TBD   |
| #49   | [L-1] Item timers and expiring-soon flag         | S        | TBD   |
| #50   | [L-2] Retention background jobs                  | M        | TBD   |
| #51   | [L-3] Finish flow and space-note prompt          | S        | TBD   |
| #52   | [L-4] Not-finished flow and in-progress shelf    | M        | TBD   |
| #53   | [L-5] Recently Deleted view and restore          | M        | TBD   |
| #54   | [L-6] Capacity enforcement and slot counts       | M        | TBD   |

## Not in this sprint

- #46 [D-4] "Still want this?" prompt: closed. The PRD removed DECK-3; read later now repeats until the timer runs out.
- Shared spaces (#55), RSS (#61) and notifications (#67): Sprint 3.

## Definition of done

- Acceptance criteria in the issue are met.
- Tests pass in CI, and the PR is reviewed by the partner and merged.

---

# Sprint 3 planning

## Sprint goal

Users can share a space with invited people, subscribe to capped RSS feeds and receive notifications, and the app is tested, reviewed and piloted.

## Dates

- Start: 2026-12-12
- End: 2026-12-15

## Roles (rotate each sprint)

- Product Owner: TBD
- Scrum Master: TBD

## Selected issues

| Issue | Title                                              | Estimate | Owner |
| ----- | -------------------------------------------------- | -------- | ----- |
| #55   | [E6] Shared spaces (epic)                          | --       | TBD   |
| #56   | [SH-1] Invitations and membership                  | M        | TBD   |
| #57   | [SH-2] Sync between members                        | L        | TBD   |
| #58   | [SH-3] Attribution and new-since indicator         | S        | TBD   |
| #59   | [SH-4] Per-person item state                       | M        | TBD   |
| #60   | [SH-5] Leaving a space                             | S        | TBD   |
| #61   | [E7] RSS (epic)                                    | --       | TBD   |
| #62   | [R-1] RSS and Atom adapters                        | M        | TBD   |
| #63   | [R-2] Feed subscription, discovery and routing     | M        | TBD   |
| #64   | [R-3] Feed refresh jobs                            | M        | TBD   |
| #65   | [R-4] Per-feed cap, refill and seen-post exclusion | M        | TBD   |
| #66   | [R-5] OPML import and export                       | S        | TBD   |
| #67   | [E8] Notifications (epic)                          | --       | TBD   |
| #68   | [N-1] Web push subscription and sending            | M        | TBD   |
| #69   | [N-2] Notification events and settings             | S        | TBD   |
| #71   | [E10] Testing and release (epic)                   | --       | TBD   |
| #72   | [T-1] Integration and end-to-end tests             | M        | TBD   |
| #73   | [T-2] Timer and retention tests                    | S        | TBD   |
| #74   | [T-3] Shared-space permission and sync tests       | M        | TBD   |
| #75   | [T-4] Embed provider tests                         | S        | TBD   |
| #76   | [T-5] Security and accessibility review            | M        | TBD   |
| #77   | [T-6] Pilot deployment and user evaluation         | M        | TBD   |

## Not in this sprint

- #70 [E9] Experimental extensions: unscheduled.

## Definition of done

- Acceptance criteria in the issue are met.
- Tests pass in CI, and the PR is reviewed by the partner and merged.
