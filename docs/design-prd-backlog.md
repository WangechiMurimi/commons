# Design–PRD backlog

During the build phase (#92), the front end follows the design canvas. This file collects every place where the canvas and the PRD disagree, plus open design questions, to settle in the PRD phase: keep, change or drop each row.

## Canvas and PRD

| Topic                    | Canvas (what the build does now)                           | PRD                                                                  |
| ------------------------ | ---------------------------------------------------------- | -------------------------------------------------------------------- |
| End of the deck          | Loop marker and empty state only                           | Translucent end card, "All done!" or "Saved for later" (DECK-4)      |
| Space note               | A list of separate thoughts                                | One continuous note that autosaves (SPC-2)                           |
| Restore                  | Always restores                                            | Only into a space with a free slot (LIFE-4)                          |
| Not finished             | No extra month                                             | One extra month (LIFE-3); stacking with the swap is an open question |
| Item note                | Editable only through "Where did you stop?"                | Add or edit on any item (SPC-4)                                      |
| Removed content          | No "gone" card                                             | Shows as gone, releasable in one tap (EMB-3)                         |
| Full shared space        | Blocked in the save sheet with no way forward              | Offers to review that space (CAP-4)                                  |
| Timer                    | "90 days" in the save sheet, "[2 or 3] months" in Settings | Open question; keep the length in configuration                      |
| Capacity numbers         | "30 slots" sample                                          | Open question; configuration                                         |
| Notification types       | Expiring soon, waiting in progress, leaving Let go         | Open question (NOT-1)                                                |
| Shared spaces            | "Designed later"                                           | SHR-1 to 4                                                           |
| Names and colours        | "Let go"; six space colours                                | "Recently Deleted" in requirements; colours per ADR 0017             |
| In-progress and capacity | In-progress items use slots                                | Agrees (ADR 0016)                                                    |
| Still want this?         | No read-later pass limit                                   | Keep-or-release prompt after a set number of passes (DECK-3)         |
| Shelf size               | 8 slots                                                    | About three (LIFE-3)                                                 |
| Shelf swap               | Set back from the shelf adds 15 days, once                 | Not finished adds one month (LIFE-3)                                 |
| Let go countdown         | "30 days left" on every row                                | Per-item days left (LIFE-4); needs a let-go timestamp                |
| Space note audio         | "Record thought" adds typed text; fake audio player        | Record, play back and delete audio (SPC-3)                           |
| Shared space limit       | 10 slots for Our travels                                   | Open question (LIFE-5); build uses the personal number               |
| Manage shared spaces     | Manage spaces lists personal spaces only                   | Users manage their spaces, shared ones included (SPC-1)              |

## Build before the canvas build phase

What the code on this branch had before #92, which the canvas build replaces.

| Area        | Earlier build                                                | Canvas                                                   |
| ----------- | ------------------------------------------------------------ | -------------------------------------------------------- |
| Desktop nav | Wide labelled rail with "Add to Commons" and Let go          | 64 px icon rail plus the My spaces panel                 |
| Wordmark    | "commons"                                                    | "c."                                                     |
| Account     | Dropdown with disabled Profile and Settings, theme, sign out | A Profile and settings page                              |
| Phone tabs  | Spaces, add, Manage spaces, Let go                           | Spaces, Save a link, Manage spaces, Profile and settings |
| Save        | "Add to Commons" placeholder page                            | "Save a link" sheet                                      |

## Open design questions

- **Save sheet wording:** the canvas labels personal spaces "Shared pool", which reads like a shared space. Proposed: "Personal pool".
