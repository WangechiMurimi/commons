# Sprint planning

Sprints map to GitHub milestones. Screens come from the design canvas, named by file (for example `Main.dc.html`).

Owner is who did the work, taken from the issue's assignees and the authors of the merged PRs that reference it. Since 2026-12-13 Collins owns the database and Supabase repositories, and Wangechi the interface, the shared contracts and the wiring into the app. Status was audited on 2026-12-15.

---

# Sprint 1 planning

## Sprint goal

Users can sign in, create spaces with a written note, and save a link into a space from the save sheet, inside a responsive app shell.

## Dates

- Start: 2026-12-03
- End: 2026-12-08

## Roles (rotate each sprint)

- Product Owner: Wangechi
- Scrum Master: Collins

## Selected issues

| Issue | Title                                              | Estimate | Owner    | Status                                                                |
| ----- | -------------------------------------------------- | -------- | -------- | --------------------------------------------------------------------- |
| #21   | [E1] Foundation and authentication (epic)          | --       | Both     | Open                                                                  |
| #22   | [F-1] Project scaffolding and CI/CD                | S        | Wangechi | Done (#78)                                                            |
| #23   | [F-2] Database schema and access policies          | M        | Collins  | Done (#84)                                                            |
| #24   | [F-3] Authentication, onboarding and account prefs | L        | Both     | Open: sign-in, guard, recovery, Google and profile shipped (#96–#207) |
| #25   | [F-4] Installable web app                          | S        | Wangechi | Done (#113, #165)                                                     |
| #26   | [F-5] Initial application layout                   | M        | Wangechi | Done (#86)                                                            |
| #28   | [C-1] Save endpoint and item creation              | M        | Collins  | Done (#91)                                                            |
| #29   | [C-2] Save sheet UI                                | M        | Wangechi | Done (#94)                                                            |
| #36   | [E3] Spaces and notes (epic)                       | --       | Both     | Open                                                                  |
| #37   | [S-1] Space management                             | M        | Both     | Done (#94, #100)                                                      |
| #38   | [S-2] Written space note                           | S        | Both     | Done (#94; Supabase in #163)                                          |
| #39   | [S-3] Audio recordings in space notes              | M        | --       | Dropped: audio notes cut (#120, #144)                                 |
| #40   | [S-4] Item notes                                   | S        | Collins  | Done (#93)                                                            |
| #41   | [S-5] Responsive workspace                         | M        | Wangechi | Done (#86)                                                            |

## Not in this sprint

- #27 [E2] Capture and content: share targets, embeds and removed-content detection come in Sprint 2.
- Card deck (#42) and lifecycle (#48): Sprint 2, once spaces and items exist.

## Outcome

No issue closed by 2026-12-08. They were finished later, once the schema (#84) and the interface built from the design canvas (#94) landed. Open issues moved to the Sprint 3 milestone.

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

- Product Owner: Wangechi
- Scrum Master: Collins

## Selected issues

| Issue | Title                                            | Estimate | Owner    | Status                                                     |
| ----- | ------------------------------------------------ | -------- | -------- | ---------------------------------------------------------- |
| #27   | [E2] Capture and content (epic)                  | --       | Both     | Open                                                       |
| #30   | [C-3] Android share target                       | S        | Wangechi | Done (#113)                                                |
| #31   | [C-4] iOS Shortcut                               | M        | Both     | Open: setup page shipped (#173)                            |
| #32   | [C-5] Bookmarklet and paste-to-save              | S        | Wangechi | Done (#113)                                                |
| #33   | [C-6] oEmbed resolution service                  | M        | Collins  | Open                                                       |
| #34   | [C-7] Inline embed player and link card fallback | M        | Wangechi | Done (#131)                                                |
| #35   | [C-8] Removed-content detection                  | M        | Wangechi | Open: gone items shipped in #131; ready to check and close |
| #42   | [E4] Card deck (epic)                            | --       | Wangechi | Open                                                       |
| #43   | [D-1] Deck generation and urgency order          | M        | Wangechi | Done (#94)                                                 |
| #44   | [D-2] Card component and swipe interactions      | L        | Wangechi | Open: swipe shipped (#114)                                 |
| #45   | [D-3] Item state changes from deck actions       | M        | Wangechi | Done (#94)                                                 |
| #47   | [D-5] End-of-deck state                          | S        | Wangechi | Done (#94)                                                 |
| #81   | [D-6] Deck and list view switch                  | M        | Wangechi | Done (#94; grid in #155)                                   |
| #48   | [E5] Item lifecycle and capacity (epic)          | --       | Both     | Open                                                       |
| #49   | [L-1] Item timers and expiring-soon flag         | S        | Wangechi | Done (#94)                                                 |
| #50   | [L-2] Retention background jobs                  | M        | Collins  | Open                                                       |
| #51   | [L-3] Finish flow and space-note prompt          | S        | Wangechi | Done                                                       |
| #52   | [L-4] Not-finished flow and in-progress shelf    | M        | Wangechi | Done (#94)                                                 |
| #53   | [L-5] Recently Deleted view and restore          | M        | Wangechi | Done (#94)                                                 |
| #54   | [L-6] Capacity enforcement and slot counts       | M        | Wangechi | Done (#94; ADR in #89)                                     |

## Not in this sprint

- #46 [D-4] "Still want this?" prompt: closed. The PRD removed DECK-3; read later now repeats until the timer runs out.
- Shared spaces (#55), RSS (#61) and notifications (#67): Sprint 3.

## Outcome

Most deck and lifecycle issues closed on 2026-12-12 with the interface build (#94). Capture issues closed in Sprint 3. Open issues moved to the Sprint 3 milestone.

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

- Product Owner: Collins
- Scrum Master: Wangechi

## Selected issues

| Issue | Title                                              | Estimate | Owner    | Status                                        |
| ----- | -------------------------------------------------- | -------- | -------- | --------------------------------------------- |
| #55   | [E6] Shared spaces (epic)                          | --       | Both     | Open                                          |
| #56   | [SH-1] Invitations and membership                  | M        | Both     | Done (#117; Supabase in #159)                 |
| #57   | [SH-2] Sync between members                        | L        | Wangechi | Done (#136)                                   |
| #58   | [SH-3] Attribution and new-since indicator         | S        | Wangechi | Done (#117, #162)                             |
| #59   | [SH-4] Per-person item state                       | M        | --       | Open, not started                             |
| #60   | [SH-5] Leaving a space                             | S        | Wangechi | Done (#117)                                   |
| #61   | [E7] RSS (epic)                                    | --       | Both     | Open                                          |
| #62   | [R-1] RSS and Atom adapters                        | M        | Collins  | Open                                          |
| #63   | [R-2] Feed subscription, discovery and routing     | M        | Both     | Done (#132; Supabase in #206)                 |
| #64   | [R-3] Feed refresh jobs                            | M        | Collins  | Open                                          |
| #65   | [R-4] Per-feed cap, refill and seen-post exclusion | M        | Collins  | Open                                          |
| #66   | [R-5] OPML import and export                       | S        | --       | Open, not started                             |
| #67   | [E8] Notifications (epic)                          | --       | Both     | Open                                          |
| #68   | [N-1] Web push subscription and sending            | M        | Collins  | Open: permission prompt shipped (#196)        |
| #69   | [N-2] Notification events and settings             | S        | Wangechi | Open: switches saved (#196, #205)             |
| #71   | [E10] Testing and release (epic)                   | --       | Both     | Open                                          |
| #72   | [T-1] Integration and end-to-end tests             | M        | Both     | Open: journeys added with each feature        |
| #73   | [T-2] Timer and retention tests                    | S        | Wangechi | Done (#140)                                   |
| #74   | [T-3] Shared-space permission and sync tests       | M        | --       | Open                                          |
| #75   | [T-4] Embed provider tests                         | S        | Wangechi | Done (#139)                                   |
| #76   | [T-5] Security and accessibility review            | M        | Collins  | Open                                          |
| #77   | [T-6] Pilot deployment and user evaluation         | M        | Collins  | Open: deployed on Netlify; evaluation not run |

## Added during the sprint

Work that wasn't planned but was needed to ship the selected stories.

| Issue            | Work                                                     | Owner    | Status                             |
| ---------------- | -------------------------------------------------------- | -------- | ---------------------------------- |
| #85              | Schema review follow-ups                                 | Collins  | Done (#95, #97)                    |
| #92              | Clickable front end from the design canvas               | Wangechi | Done (#94)                         |
| #116             | Dark palette                                             | Wangechi | Done (#137)                        |
| #121             | Item notes in the space note, audio dropped (database)   | Collins  | Done (#144)                        |
| #122             | Warn before leaving with an unsaved note                 | Wangechi | Done (#149)                        |
| #124             | Grid view                                                | Wangechi | Done (#155)                        |
| #126             | Supabase items, space-notes and feeds repositories       | Collins  | Open: #127, #142, #163, #179, #206 |
| #135             | First-run checklist                                      | Wangechi | Done (#156)                        |
| #141             | Version-checked space note saves                         | Collins  | Done (#163)                        |
| #143             | Accept only http(s) item URLs                            | Wangechi | Done (#177)                        |
| #145             | Supabase sharing repository                              | Collins  | Done (#159)                        |
| #148             | Who added an item, from Supabase                         | Wangechi | Done (#162)                        |
| #153, #160, #164 | Claude Code hooks, agents, MCP servers and pr-gate skill | Both     | Done (#154, #161, #167)            |
| #157, #176       | Component tests timing out on a busy machine             | Wangechi | #157 done (#174); #176 open (#186) |
| #158             | One rule for an unsaved space note                       | Wangechi | Done (#187)                        |
| #166             | Guard each repository's Supabase wiring                  | Wangechi | Done (#185)                        |
| #188–#193, #199  | UI fixes from the first deploy                           | Wangechi | Done (#202)                        |
| #194             | Announce each failed notification save                   | Wangechi | Done (#205)                        |
| #198             | Create a space as shared                                 | Wangechi | Done (#203)                        |

Also merged: Google sign-in return (#171) and profile name and email (#207), both for #24, and four Dependabot updates (#181–#184).

## Not in this sprint

- #70 [E9] Experimental extensions: unscheduled.

## Outcome

On 2026-12-15 the Sprint 3 milestone had 19 issues closed and 28 open, counting the epics and the issues carried over from Sprints 1 and 2. Shared spaces work end to end on Supabase. Feeds can be added and routed but aren't fetched yet. Notification switches save, but nothing is sent.

Carried over:

- Feeds: fetching and caps (#62, #64, #65), OPML (#66).
- Notifications and jobs: push sending and events (#68, #69), retention jobs (#50).
- Items: per-person state (#59), iOS Shortcut (#31), oEmbed service (#33), card component (#44).
- Testing and release: #72, #74, #76, #77; test timeouts (#176).
- Account settings remainder: #24.
- Follow-ups filed during the sprint: #119, #133, #134, #168, #200, #201, #204.
- Ready to check and close: #35.

## Definition of done

- Acceptance criteria in the issue are met.
- Tests pass in CI, and the PR is reviewed by the partner and merged.
