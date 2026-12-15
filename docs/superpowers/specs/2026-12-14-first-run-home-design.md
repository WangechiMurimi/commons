# First-run home — design

Date: 2026-12-14 · Status: approved as issue #135 (smaller version, below)

## Intent

A working app needs a first run that isn't a blank page. A new user signs in and lands on a home page that teaches the core loop (make a space, save a link, work through the deck), so the finite-deck idea is clear in the first few minutes. Supabase is being connected, so real accounts will start empty.

## Decided

- Sign-in is the first screen for anyone signed out (already true: `RequireAuth` sends them to `/login`).
- The empty blocks and the tutorial are one thing: a three-step checklist on the home page.
- The checklist appears only for brand-new accounts. Someone who later empties their spaces sees the plain empty state, not the checklist.
- Storage is approach C: an onboarding repository, backed by browser storage now and by Supabase later.

## Goals

- A brand-new account never opens to an empty page, on desktop or phone.
- Each step leads straight to doing the thing, and ticks itself when done.
- Once all three are done, the checklist hides for good.

## Non-goals

- A modal or overlay tour, or coach marks on other pages.
- Tracking analytics on onboarding.
- Empty states on other pages (Let go, Manage spaces, the deck); they keep their current text.

## Anti-goals

- Blocking the app until the tutorial is finished. Every step can be skipped, and so can the whole checklist.
- Showing the checklist again to someone who finished it (apart from the known gap below).

## Approaches

|                | Approach                                                                          | Trade-off                                                                                                               |
| -------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| A              | `profiles.onboarded_at` in Supabase                                               | Works on every device. Needs a migration, pgTAP, a column grant and an ADR 0015 note, on Collins's side before the 15th |
| B              | Browser storage only                                                              | Ships today, with no DB work. Returning users see it again on a new device                                              |
| **C (chosen)** | `OnboardingRepository` with a browser implementation now and a Supabase one later | Same UI either way. Follows the repository pattern (in-memory first). Has B's gap until the column lands                |

## Design

**The checklist** replaces "No spaces yet." on the home page (`SpacesHomePage`). On desktop, the redirect to the first space is skipped while the checklist is showing.

```
Welcome to Commons
Three steps to get going.                     [Skip for now]

[ 1 ] Create your first space          ✓ / → opens Manage spaces' create form
      Spaces are your own categories, each with limited slots.
[ 2 ] Save a link                      ✓ / → opens Save a link
      Paste a link, or use the bookmarklet or share sheet.
[ 3 ] Try the deck                     ✓ / → opens the first space
      Swipe right to read later, left to let go, tap to open.
```

- **Step 1 is done** when the user has at least one space (worked out from data).
- **Step 2 is done** when the user has at least one item (worked out from data).
- **Step 3 is done** the first time the user releases, keeps for later or opens a real card in a space. Until a space exists it isn't a link. (No practice card: out of scope in #135.)
- **When all three are done**, or the user picks "Skip for now", the checklist calls `markFinished()` and is gone for good.
- **Brand-new** means the checklist has never started or finished, and the account has no spaces and no items when the home page first loads. The checklist is then marked started, so it keeps showing after step 1 adds data. An existing account with data that has never started it is marked finished silently, so current users never see it.

**`OnboardingRepository`** (`src/features/onboarding/`):

- `get(userId): Promise<OnboardingState>`, where the state is `{ startedAt, deckTriedAt, finishedAt }`, each an ISO time or null. This replaces #135's `hasFinished`: started and deck-tried also need reading.
- `markStarted(userId)`, `markDeckTried(userId)`, `markFinished(userId)`: each `Promise<void>`, set once and never overwritten.
- The browser implementation uses a `localStorage` key per user id. The in-memory implementation is for tests. Both run the same contract suite.
- Wired through `AppProviders` like the other repositories. Hooks: `useOnboarding()` (query) and `useFinishOnboarding()` (mutation).
- Later (Collins): a Supabase implementation on profile columns for the three times, with an update grant on that column, an ADR 0015 note and pgTAP. The UI is unchanged.

**Accessibility:** the checklist is an ordered list with a heading. Each step's state is in its accessible name ("Create your first space, done"). Axe runs on the home page in the checklist state.

**Tests:**

- Repository contract tests.
- Component tests: steps tick from data, step 3 ticks from the stored deck-tried time, skip hides the checklist, existing data marks it finished silently, a reload after step 1 still shows it, desktop skips the redirect only while it shows.
- Hooking step 3 into the deck's actions waits for #123, which changes SpacePage.
- One Playwright journey: new account, then three steps, then the checklist is gone.
- Axe on the checklist state.

## Known gap

Until `profiles.onboarded_at` exists, a brand-new user who opens Commons in a second browser before finishing sees the checklist there too. Steps 1 and 2 show as done from data.

## Left to the builder

- Copy wording beyond the sketch, and visual styling within the existing tokens.
