# Commons — Design specification

What the design canvas specifies, where the build differs, and where the canvas and the PRD disagree.

- **Source:** the canvas snapshot in `design/project/` (canvas version `1796923765-2064`). Refer to it as "the design canvas" and to screens by file name; never link the canvas itself.
- **Tokens:** `src/index.css`. This document names tokens; it doesn't repeat their values.
- **Screens to code:** `screens` in `.design-sync.json`.
- **Requirements:** [prd.md](prd.md) wins over the canvas unless a section below says otherwise.

## Look

| Element      | Choice                                                                                                                     | Why                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Typefaces    | Georgia for headings (`--font-heading`, weight 400); system UI for body (`--font-sans`)                                    | Calm, editorial; nothing to download                                                                                  |
| Palette      | Forest and sage on warm off-white (`--primary`, `--background`, `--card`, `--frame`); sage `--brand` shared by both themes | One quiet family, so content and space colours stand out                                                              |
| Space colour | Six named tints: sage, sand, mist, heather, clay, straw (`--space-*`)                                                      | Stored by name so the palette can change (ADR 0017)                                                                   |
| Shape        | Pill buttons, 20 px chips (`--radius-chip`), 12–20 px cards, soft card shadow (`--shadow-card`)                            | Soft, touchable controls                                                                                              |
| Urgency      | Clay wash for "Expiring soon" (`--expiring`); clay for a full shelf and swaps (`--warn`)                                   | One warm signal colour against the greens                                                                             |
| Dark mode    | Deep, muted forest surfaces with neutral white text and primary buttons, not black (`.dark`)                               | Asked for on `Settings.dc.html`; the canvas has no dark boards. White text keeps the green from saturating everything |
| Scale        | Root font size 87.5%; spacing and type are in rem, so the whole UI scales with it                                          | The canvas sizes crowded the screen; a percentage keeps the reader's browser text size                                |
| Scrollbars   | Thin (6 px), rounded, translucent thumb on a hidden, inset track                                                           | Quiet chrome; Firefox gets the thin standard scrollbar                                                                |
| Contrast     | Canvas values below WCAG 2.2 AA are darkened in tokens: muted text, empty progress ring, toggle-off track                  | The PRD requires AA; fix in tokens, not per screen                                                                    |

## Navigation

**Desktop** (`Main`, `SaveSheet`, `ManageSpaces`, `Settings`): up to four columns.

1. **Rail:** 64 px, forest (`--frame`), on the same full-window background as the page (no backdrop or rounded app frame), the `c.` wordmark and four icon links with labels for assistive tech: Spaces, Save a link, Manage spaces, Profile and settings.
2. **My spaces panel** (`Main` only): search ("No spaces match."), Personal and Shared lists with swatch and item count, "+ New space", **Let go** with its count, and the personal capacity line.
3. **Workspace:** the page itself.
4. **Space notes and in progress panel** (`Main` only): the space note, then the in-progress shelf.

**Phone** (`MobileHome`, `MobileReview`, `MobileInProgress`): a forest pill tab bar with the same four links. Spaces is home. A space opens full screen; its note and in-progress shelf open from buttons in its header. Let go is reached from Manage spaces ("Open Let go →").

## Screens

| Screen                     | Purpose                          | Regions and states                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Stories                                          |
| -------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `Main.dc.html`             | Space workspace                  | Heading with Deck/List switch (`aria-pressed`) and "+ Save". **Deck:** stacked card (source, days chip, title, media by kind, meta); Release · Open now · Later, with ← → Enter; undo toast on release; loop marker after a full pass; empty state "Nothing waiting here." **List:** same items and actions. **Open item:** embed or "Read on the source ↗", "Where I stopped", "Add a note", Finished / Not finished prompts. **Let go:** rows with reason, days left and Restore. **Swap mode:** shelf outlined in clay, "Pick one to set back in the deck". | DECK-1, 2, 4, 5; SPC-2, 4; LIFE-1 to 5; EMB-1, 2 |
| `SaveSheet.dc.html`        | Save a link                      | Modal sheet: link with live preview (title, source · kind), Space radio list with slots left, "Add a note" (optional, goes to the space note), Cancel / Save. States: personal spaces full ("Review a space →"), duplicate link, saved ("Saved to {space}", Save another / Go to {space}). Bookmarklet chip.                                                                                                                                                                                                                                                   | CAP-3, CAP-4, LIFE-1, LIFE-5                     |
| `ManageSpaces.dc.html`     | Create, rename and delete spaces | Capacity line; New space (name, colour radios, Create); Personal list with "N waiting · N in progress" and Open / Rename / Delete; inline rename; inline delete confirm naming where items go; status line after delete; "Open Let go →".                                                                                                                                                                                                                                                                                                                      | SPC-1, LIFE-4, LIFE-5                            |
| `Settings.dc.html`         | Profile and settings             | Profile header (cover, photo, name, counts). Sections: Personal information (name, email, change cover, change photo); Appearance (theme); Send to Commons setup (Android install, iOS shortcut, bookmarklet); Notifications (expiring soon, waiting in progress, leaving Let go); RSS subscriptions (add feed to a space, cap, remove); Capacity and retention (read-only rules); Privacy and account (download my data, sign out, delete account and all data).                                                                                              | ACC-1, CAP-1 to 3, NOT-1, RSS-1, RSS-2, LIFE-5   |
| `MobileHome.dc.html`       | Phone home: my spaces            | Capacity line ("23 of 30 slots in use"), spaces with "N waiting · N in progress", "+ New space", Shared group.                                                                                                                                                                                                                                                                                                                                                                                                                                                 | SPC-1, LIFE-5, SHR-2                             |
| `MobileReview.dc.html`     | Phone space view                 | "← Spaces", space name, Space notes button, in-progress link with pips; the deck with Release · Open now · Later; open item with the stop prompt; empty state.                                                                                                                                                                                                                                                                                                                                                                                                 | DECK-1, 2, 4; LIFE-2, 3; SPC-2                   |
| `MobileInProgress.dc.html` | Phone in-progress sheet          | Sheet over the space: items with stop points, Resume, and swap ("+15 days") when opening a card with a full shelf.                                                                                                                                                                                                                                                                                                                                                                                                                                             | LIFE-3                                           |

## Where the build differs

As of #116. Each row is resolved by the issue named, or records a deliberate change.

| Area              | Build                                                                                                           | Canvas                                                           | Issue     |
| ----------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------- |
| Phone in progress | The notes and in-progress panel opens below the deck                                                            | A separate `MobileInProgress.dc.html` sheet over the space       | #41       |
| Phone deck        | Deck/Grid switch shown on phone too                                                                             | No switch on phone                                               | #81       |
| Settings          | Opens on Personal information; install and shortcut disabled; no RSS section, feeds are added on the Feeds page | Opens on Send to Commons setup; has an RSS subscriptions section | #24, #126 |
| App frame         | The page fills the window; no backdrop or maximum width                                                         | A rounded app frame on a grey backdrop                           | #116      |
| Size              | Everything one step smaller (87.5% root font size)                                                              | 16 px base                                                       | #116      |
| Dark palette      | Muted forest with neutral whites; a darker light-mode rail                                                      | No dark boards; rail `#29372e`                                   | #116      |

## Canvas and PRD

Where they disagree, and which one the build follows. The PRD wins unless a row says otherwise.

| Topic                    | Canvas                                                     | Build follows                                                                                                                                    |
| ------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| End of the deck          | Loop marker and empty state only                           | PRD: translucent end card, "All done!" or "Saved for later", go round again (DECK-4)                                                             |
| Space note               | A list of separate thoughts                                | PRD: one continuous note that autosaves (SPC-2), in the canvas panel style                                                                       |
| Restore                  | Always restores                                            | PRD: only into a space with a free slot (LIFE-4)                                                                                                 |
| Not finished             | No extra month                                             | PRD: one extra month (LIFE-3); stacking with the swap is an open question                                                                        |
| Item note                | Editable only through "Where did you stop?"                | ADR 0019: "Add a note" adds to the space note under the item's title and link; cards show no note (SPC-4); the stop point is kept apart (LIFE-3) |
| Item view                | Deck/List switch; a list of items                          | PRD: a grid (DECK-5)                                                                                                                             |
| Removed content          | No "gone" card                                             | PRD: shows as gone, releasable in one tap (EMB-3)                                                                                                |
| Full space in save sheet | "Review a space →" only when all personal spaces are full  | PRD: a full space offers to review that space (CAP-4)                                                                                            |
| Let go countdown         | Same days left on every row                                | PRD: per-item days left before permanent deletion (LIFE-4)                                                                                       |
| Manage shared spaces     | Lists personal spaces only                                 | PRD: users manage their spaces, shared ones included (SPC-1)                                                                                     |
| New space kind           | Name, colour and Create only                               | PRD: a shared space has its own limit, shared by invite (SHR-1); radio cards as in the save sheet                                                |
| Timer                    | "90 days" in the save sheet, "[2 or 3] months" in Settings | Open question: keep the length in configuration                                                                                                  |
| Capacity numbers         | "30 slots" sample; 10 for a shared space                   | Open question: configuration                                                                                                                     |
| Notification types       | Expiring soon, waiting in progress, leaving Let go         | Open question (NOT-1); the canvas list is a proposal                                                                                             |
| Shared spaces            | "Designed later"                                           | PRD (SHR-1 to 4); design to follow                                                                                                               |
| Shelf and swap           | Eight slots; a swap gives 15 days, once                    | Both agree (LIFE-3)                                                                                                                              |
| Read later               | Repeats with no pass limit                                 | Both agree (DECK-4; DECK-3 retired)                                                                                                              |
| Names and colours        | "Let go"; six space colours                                | Both agree: "Let go" in the interface; colours per ADR 0017                                                                                      |
| In-progress and capacity | In-progress items use slots                                | Both agree (ADR 0016)                                                                                                                            |

## Open design decisions

- **Save sheet wording:** the canvas labels personal spaces "Shared pool", which reads like a shared space. The build says "Personal pool"; confirm on the canvas.
