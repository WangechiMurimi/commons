# Commons — Design specification

What the design canvas specifies, where the build differs, and where the canvas and the PRD disagree.

- **Source:** the canvas snapshot in `design/project/` (canvas version `1796923765-2064`). Refer to it as "the design canvas" and to screens by file name; never link the canvas itself.
- **Tokens:** `src/index.css`. This document names tokens; it doesn't repeat their values.
- **Screens to code:** `screens` in `.design-sync.json`.
- **Requirements:** [prd.md](prd.md) wins over the canvas unless a section below says otherwise.

## Look

| Element      | Choice                                                                                                    | Why                                                            |
| ------------ | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Typefaces    | Georgia for headings (`--font-heading`, weight 400); system UI for body (`--font-sans`)                   | Calm, editorial; nothing to download                           |
| Palette      | Forest and sage on warm off-white (`--primary`, `--background`, `--card`, `--frame`)                      | One quiet family, so content and space colours stand out       |
| Space colour | Six named tints: sage, sand, mist, heather, clay, straw (`--space-*`)                                     | Stored by name so the palette can change (ADR 0017)            |
| Shape        | Pill buttons, 20 px chips (`--radius-chip`), 12–20 px cards, soft card shadow (`--shadow-card`)           | Soft, touchable controls                                       |
| Urgency      | Clay wash for "Expiring soon" (`--expiring`); clay for a full shelf and swaps (`--warn`)                  | One warm signal colour against the greens                      |
| Dark mode    | Warm charcoal, not black (`.dark`)                                                                        | Asked for on `Settings.dc.html`; the canvas has no dark boards |
| Contrast     | Canvas values below WCAG 2.2 AA are darkened in tokens: muted text, empty progress ring, toggle-off track | The PRD requires AA; fix in tokens, not per screen             |

## Navigation

**Desktop** (`Main`, `SaveSheet`, `ManageSpaces`, `Settings`): up to four columns.

1. **Rail:** 64 px, forest (`--frame`), the `c.` wordmark and four icon links with labels for assistive tech: Spaces, Save a link, Manage spaces, Profile and settings.
2. **My spaces panel** (`Main` only): search ("No spaces match."), Personal and Shared lists with swatch and item count, "+ New space", **Let go** with its count, and the personal capacity line.
3. **Workspace:** the page itself.
4. **Space notes and in progress panel** (`Main` only): the space note, then the in-progress shelf.

**Phone** (`MobileHome`, `MobileReview`, `MobileInProgress`): a forest pill tab bar with the same four links. Spaces is home. A space opens full screen; its note and in-progress shelf open from buttons in its header. Let go is reached from Manage spaces ("Open Let go →").

## Screens

| Screen                     | Purpose                          | Regions and states                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Stories                                             |
| -------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `Main.dc.html`             | Space workspace                  | Heading with Deck/List switch (`aria-pressed`) and "+ Save". **Deck:** stacked card (source, days chip, title, media by kind, meta, "My note"); Release · Open now · Later, with ← → Enter; undo toast on release; loop marker after a full pass; empty state "Nothing waiting here." **List:** same items and actions. **Open item:** embed or "Read on the source ↗", "Where I stopped", Finished / Not finished prompts. **Let go:** rows with reason, days left and Restore. **Swap mode:** shelf outlined in clay, "Pick one to set back in the deck". | DECK-1, 2, 4, 5; SPC-2, 3, 4; LIFE-1 to 5; EMB-1, 2 |
| `SaveSheet.dc.html`        | Save a link                      | Modal sheet: link with live preview (title, source · kind), Space radio list with slots left, optional note, Cancel / Save. States: personal spaces full ("Review a space →"), duplicate link, saved ("Saved to {space}", Save another / Go to {space}). Bookmarklet chip.                                                                                                                                                                                                                                                                                  | CAP-3, CAP-4, LIFE-1, LIFE-5                        |
| `ManageSpaces.dc.html`     | Create, rename and delete spaces | Capacity line; New space (name, colour radios, Create); Personal list with "N waiting · N in progress" and Open / Rename / Delete; inline rename; inline delete confirm naming where items go; status line after delete; "Open Let go →".                                                                                                                                                                                                                                                                                                                   | SPC-1, LIFE-4, LIFE-5                               |
| `Settings.dc.html`         | Profile and settings             | Profile header (cover, photo, name, counts). Sections: Personal information (name, email, change cover, change photo); Appearance (theme); Send to Commons setup (Android install, iOS shortcut, bookmarklet); Notifications (expiring soon, waiting in progress, leaving Let go); RSS subscriptions (add feed to a space, cap, remove); Capacity and retention (read-only rules); Privacy and account (download my data, sign out, delete account and all data).                                                                                           | ACC-1, CAP-1 to 3, NOT-1, RSS-1, RSS-2, LIFE-5      |
| `MobileHome.dc.html`       | Phone home: my spaces            | Capacity line ("23 of 30 slots in use"), spaces with "N waiting · N in progress", "+ New space", Shared group.                                                                                                                                                                                                                                                                                                                                                                                                                                              | SPC-1, LIFE-5, SHR-2                                |
| `MobileReview.dc.html`     | Phone space view                 | "← Spaces", space name, Space notes button, in-progress link with pips; the deck with Release · Open now · Later; open item with the stop prompt; empty state.                                                                                                                                                                                                                                                                                                                                                                                              | DECK-1, 2, 4; LIFE-2, 3; SPC-2                      |
| `MobileInProgress.dc.html` | Phone in-progress sheet          | Sheet over the space: items with stop points, Resume, and swap ("+15 days") when opening a card with a full shelf.                                                                                                                                                                                                                                                                                                                                                                                                                                          | LIFE-3                                              |

## Where the build differs

As of #86. Each row is resolved by the issue named.

| Area        | Build                                                        | Canvas                                                   | Issue |
| ----------- | ------------------------------------------------------------ | -------------------------------------------------------- | ----- |
| Desktop nav | Wide labelled rail with "Add to Commons" and Let go          | 64 px icon rail plus the My spaces panel                 | #41   |
| Wordmark    | "commons"                                                    | "c."                                                     | #41   |
| Account     | Dropdown with disabled Profile and Settings, theme, sign out | A Profile and settings page                              | ACC-1 |
| Phone tabs  | Spaces, add, Manage spaces, Let go                           | Spaces, Save a link, Manage spaces, Profile and settings | #41   |
| Save        | "Add to Commons" placeholder page                            | "Save a link" sheet                                      | #29   |

## Canvas and PRD

Where they disagree, and which one the build follows.

| Topic                    | Canvas                                                     | Build follows                                                              |
| ------------------------ | ---------------------------------------------------------- | -------------------------------------------------------------------------- |
| End of the deck          | Loop marker and empty state only                           | PRD: translucent end card, "All done!" or "Saved for later" (DECK-4)       |
| Space note               | A list of separate thoughts                                | PRD: one continuous note that autosaves (SPC-2), in the canvas panel style |
| Restore                  | Always restores                                            | PRD: only into a space with a free slot (LIFE-4)                           |
| Not finished             | No extra month                                             | PRD: one extra month (LIFE-3); stacking with the swap is an open question  |
| Item note                | Editable only through "Where did you stop?"                | PRD: add or edit on any item (SPC-4)                                       |
| Removed content          | No "gone" card                                             | PRD: shows as gone, releasable in one tap (EMB-3)                          |
| Full shared space        | Blocked in the save sheet with no way forward              | PRD: offers to review that space (CAP-4)                                   |
| Timer                    | "90 days" in the save sheet, "[2 or 3] months" in Settings | Open question: keep the length in configuration                            |
| Capacity numbers         | "30 slots" sample                                          | Open question: configuration                                               |
| Notification types       | Expiring soon, waiting in progress, leaving Let go         | Open question (NOT-1); the canvas list is a proposal                       |
| Shared spaces            | "Designed later"                                           | PRD (SHR-1 to 4); design to follow                                         |
| Names and colours        | "Let go"; six space colours                                | Canvas: "Let go" in the interface; colours per ADR 0017                    |
| In-progress and capacity | In-progress items use slots                                | Both agree (ADR 0016)                                                      |

## Open design decisions

- **Navigation:** adopt the canvas rail, My spaces panel and phone tabs as specified, or keep parts of the current shell. Decide before #41.
- **Save sheet wording:** the canvas labels personal spaces "Shared pool", which reads like a shared space. Proposed: "Personal pool".
