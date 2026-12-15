# First-run checklist Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A brand-new account opens to a three-step "Welcome to Commons" checklist on the home page, instead of "No spaces yet." (#135).

**Architecture:** A new `onboarding` feature holds a per-user state (`startedAt`, `deckTriedAt`, `finishedAt`) behind an `OnboardingRepository`, with in-memory and `localStorage` implementations. A pure function decides what the home page shows from that state plus the spaces and items. `SpacesHomePage` renders the checklist above its spaces and skips the desktop redirect while it shows.

**Tech Stack:** React, TanStack Query, Zod, Vitest + Testing Library, Tailwind v4 tokens.

**Spec:** `docs/superpowers/specs/2026-12-14-first-run-home-design.md` (amended to match issue #135).

## Global Constraints

- Branch `feat/135-first-run-checklist`; commits `type(scope): summary (#135)` with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No pushing.
- pnpm only; no new dependencies.
- TypeScript strict; no `any`, `@ts-ignore` or `!`. Types come from `z.infer`.
- Components → hooks → repository. Never touch `localStorage` from a component.
- `localStorage` is untrusted: parse what it returns with Zod, and treat a throw or a bad value as "no state yet".
- Styling uses `@theme` tokens only. Interactive controls are at least `min-h-11`; the root font size is 87.5% (PR #137), so `h-6` is 21 px.
- Out of bounds: `src/features/deck/**` and `SpacePage.tsx` (#123), and query and polling settings (#57). `providers.tsx` gets one prop plus a default (Task 1) and the empty-demo check on the defaults (Task 5), nothing else.
- Copy is fixed: heading "Welcome to Commons", lead "Three steps to get going.", button "Skip for now", steps "Create your first space" / "Save a link" / "Try the deck", with the hints from the spec.

## Review Focus

1. **Reload after step 1:** the account now has a space, so it no longer looks brand-new. The checklist must still show, because `startedAt` is set. Owner: Task 2 (logic) and Task 3 (component test).
2. **Storage blocked or garbage** (`getItem` throws, or the JSON is malformed or wrong-shaped): treat it as no state. Don't crash, and don't block the home page. Owner: Task 1.
3. **Another account on the same browser:** state is keyed by user id, so a second account starts fresh. Owner: Task 1 contract test.
4. **Onboarding query still loading on desktop:** neither redirect to the first space nor flash the checklist until the state has loaded. Owner: Task 3.
5. **Step 3 with no space yet:** "Try the deck" isn't a link until a space exists, then it links to `/s/<first space id>`. Owner: Task 3.

---

### Task 1: Onboarding repository, contract suite and provider wiring

**Files:**

- Create: `src/features/onboarding/onboarding-schema.ts`, `src/features/onboarding/onboarding-repository.ts`, `src/features/onboarding/onboarding-repository.contract.ts`, `src/features/onboarding/onboarding-repository.test.ts`, `src/features/onboarding/use-onboarding.ts`
- Modify: `src/app/providers.tsx` (one optional `onboardingRepository` prop; the default is the `localStorage` version)

**Interfaces:**

- Produces:
  - `OnboardingStateSchema` = `z.object({ startedAt: z.iso.datetime().nullable(), deckTriedAt: ..., finishedAt: ... })`, and `type OnboardingState`. Export `EMPTY_ONBOARDING: OnboardingState` (all null). Match the datetime helper the other schemas use.
  - `interface OnboardingRepository { get(userId: string): Promise<OnboardingState>; markStarted(userId: string): Promise<OnboardingState>; markDeckTried(userId: string): Promise<OnboardingState>; markFinished(userId: string): Promise<OnboardingState> }`. Each `mark*` sets its field to `now()` only if it is still null, and resolves with the new state, so the mutation can set the cache without refetching.
  - `createInMemoryOnboardingRepository(opts?: { now?: () => Date }): OnboardingRepository`
  - `createLocalStorageOnboardingRepository(opts: { storage: Pick<Storage, "getItem" | "setItem">; now?: () => Date }): OnboardingRepository`, under the key `` `commons-onboarding:${userId}` `` (export `onboardingStorageKey(userId)`).
  - `OnboardingRepositoryContext`; `useOnboarding(userId: string | undefined)` (query, key `["onboarding", userId]`, disabled while `userId` is undefined); `useMarkOnboarding()` (mutation taking `{ userId, step: "started" | "deckTried" | "finished" }`, which writes the returned state into the cache).

- [ ] **Step 1: Write the contract suite** `describeOnboardingRepositoryContract(name, make: (opts: { now: () => Date }) => OnboardingRepository)` with a fixed now of `2026-12-14T09:00:00.000Z`:
  - `it("starts empty for an unknown user")`: `get(U1)` equals `EMPTY_ONBOARDING`.
  - `it("records each step once, with the time")`: `markStarted(U1)` returns `{ startedAt: NOW, deckTriedAt: null, finishedAt: null }`, and `get(U1)` equals the same.
  - `it("never overwrites a recorded time")`: mark started at NOW, then again with now = NOW+1 day; `startedAt` stays NOW.
  - `it("keeps each user separate")`: `markFinished(U1)`, then `get(U2)` equals `EMPTY_ONBOARDING`.
  - Run it for in-memory and for `localStorage` (with a `Map`-backed fake storage).
- [ ] **Step 2: Write the `localStorage`-only tests** in `onboarding-repository.test.ts`:
  - `it("treats unreadable storage as no state")`: `getItem` throws, so `get` resolves `EMPTY_ONBOARDING`.
  - `it("ignores a malformed stored value")`: the stored value is `"{oops"` or `{"startedAt":5}`, so `get` resolves `EMPTY_ONBOARDING`.
  - `it("stores under commons-onboarding:<userId>")`.
- [ ] **Step 3: Run** `pnpm exec vitest run src/features/onboarding`. Expected: FAIL (module not found).
- [ ] **Step 4: Implement** the schema, both repositories and the hooks. If `setItem` throws, still resolve with the new state, so the session carries on.
- [ ] **Step 5: Wire** `onboardingRepository?: OnboardingRepository` into `AppProviders`, defaulting to `createLocalStorageOnboardingRepository({ storage: localStorage })` in a `useState` initialiser, and add one `OnboardingRepositoryContext.Provider`.
- [ ] **Step 6: Run** `pnpm exec vitest run src/features/onboarding && pnpm typecheck`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(onboarding): add the onboarding repository and hooks (#135)`.

### Task 2: Decide what the home page shows

**Files:**

- Create: `src/features/onboarding/first-run.ts`, `src/features/onboarding/first-run.test.ts`

**Interfaces:**

- Consumes: `OnboardingState` (Task 1).
- Produces: `firstRun(input: { state: OnboardingState; spaceCount: number; itemCount: number }): FirstRun`, where
  `type FirstRun = { kind: "hidden" } | { kind: "start" } | { kind: "finishSilently" } | { kind: "show"; steps: { space: boolean; link: boolean; deck: boolean }; allDone: boolean }`.
  - `finishedAt` set → `hidden`.
  - `startedAt` set → `show`, with `space = spaceCount > 0`, `link = itemCount > 0`, `deck = deckTriedAt !== null`, and `allDone` = all three.
  - Neither set, no spaces and no items → `start`.
  - Neither set, with any data → `finishSilently`.

- [ ] **Step 1: Write the tests**, one per rule above, plus `it("still shows after step 1 adds a space")` (`startedAt` set, `spaceCount` 1 → `show` with `space: true`, `allDone: false`) and `it("is all done once the deck is tried and data exists")`.
- [ ] **Step 2: Run** `pnpm exec vitest run src/features/onboarding/first-run.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `firstRun`.
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** `feat(onboarding): decide when the first-run checklist shows (#135)`.

### Task 3: The checklist on the home page

**Files:**

- Create: `src/features/onboarding/FirstRunChecklist.tsx`, `src/features/onboarding/FirstRunChecklist.test.tsx`
- Modify: `src/features/spaces/SpacesHomePage.tsx`, `src/features/spaces/SpacesHomePage.test.tsx`

**Interfaces:**

- Consumes: `useOnboarding`, `useMarkOnboarding` (Task 1); `firstRun` (Task 2); `useSession` (`session?.userId`), `useSpaces`, `useItems`.
- Produces: `FirstRunChecklist({ steps, firstSpaceId, onSkip }: { steps: { space: boolean; link: boolean; deck: boolean }; firstSpaceId: string | undefined; onSkip: () => void })`, a presentational component. Add a hook `useFirstRun(): { status: "loading" } | { status: "hidden" } | { status: "show"; steps; skip: () => void }` in `src/features/onboarding/use-first-run.ts`. It runs the `start`, `finishSilently` and `allDone` side effects once, each through `useMarkOnboarding`.

Markup: a `<section aria-labelledby>` with `<h2>` "Welcome to Commons", the lead text, and an `<ol>` of three items. Each step is a link (`/spaces`, `/save`, `/s/<firstSpaceId>`) whose accessible name ends ", done" when ticked. Step 3 is plain text while `firstSpaceId` is undefined. Then a "Skip for now" button. Use `min-h-11` targets, and the existing card tokens (`bg-card`, `border-line`, `rounded-panel`).

- [ ] **Step 1: Write the `FirstRunChecklist` tests:**
  - `it("links each step to its action")`: the hrefs are `/spaces`, `/save`, `/s/abc`.
  - `it("names finished steps as done")`: with `steps.space` true, the link name is "Create your first space, done".
  - `it("keeps Try the deck as text until there is a space")`: with `firstSpaceId` undefined, there's no link named /Try the deck/ and the text is visible.
  - `it("calls onSkip")`.
- [ ] **Step 2: Write the `SpacesHomePage` tests**, using `renderAt("/", { spacesRepository: createInMemorySpacesRepository(), itemsRepository: createInMemoryItemsRepository(), onboardingRepository })` for an empty account:
  - `it("greets a brand-new account with the checklist")`: the heading "Welcome to Commons" is shown, and `onboardingRepository.get(userId)` has `startedAt` set.
  - `it("keeps the checklist after a reload with a space")`: the repo is pre-marked started and the spaces are seeded with one, so the checklist shows with "Create your first space, done".
  - `it("never shows it to an account with data")`: the demo seed → no "Welcome to Commons", and `finishedAt` set.
  - `it("hides it for good on skip")`: click "Skip for now" → the heading is gone and `finishedAt` is set.
  - `it("hides it once all three steps are done")`: pre-marked started and deck-tried, one space, one item → hidden, and `finishedAt` set.
  - `it("stays on the checklist on desktop while it shows")`: `stubDesktop()`, empty account → "Welcome to Commons" is visible, and the heading "Design" is not.
  - `it("waits for the onboarding state before redirecting")`: on desktop with a never-resolving `get` and demo data, there's neither the checklist nor a redirect heading.
  - The existing "opens the first space on desktop" test must still pass.
- [ ] **Step 3: Run** `pnpm exec vitest run src/features/onboarding src/features/spaces/SpacesHomePage.test.tsx`. Expected: FAIL.
- [ ] **Step 4: Implement** `useFirstRun`, `FirstRunChecklist` and the `SpacesHomePage` changes. Render the checklist above "My spaces". Replace "No spaces yet." with nothing while the checklist shows. Redirect on desktop only when `useFirstRun` is `hidden`, and render nothing while it's `loading`.
- [ ] **Step 5: Run** the same command, then `pnpm test`. Expected: all PASS.
- [ ] **Step 6: Commit** `feat(home): show a brand-new account the first-run checklist (#135)`.

### Task 4: PRD line

**Files:**

- Modify: `docs/prd.md`

- [ ] **Step 1:** Under "### Account (ACC-1)", add: "- A brand-new account must open to a first-run checklist (create a space, save a link, try the deck) that can be skipped and doesn't come back once finished." Under the ACC-1 story's acceptance list, add: "- A brand-new account sees a three-step checklist on the home page until it finishes or skips it."
- [ ] **Step 2: Run** `pnpm format:check`. Expected: PASS.
- [ ] **Step 3: Commit** `docs(prd): add the first-run checklist under ACC-1 (#135)`.

### Task 5: Empty demo and the end-to-end journey

**Files:**

- Modify: `src/app/providers.tsx` (default repositories only)
- Create: `e2e/first-run.spec.ts`
- Modify: `e2e/a11y.spec.ts` only if its page list is the established place for axe states. Otherwise keep axe in `first-run.spec.ts`.

**Interfaces:**

- Consumes: Tasks 1–3.
- Produces: `isEmptyDemo(search: string): boolean` in `src/app/demo-mode.ts`, true when `new URLSearchParams(search).get("demo") === "empty"`. Read once from `window.location.search` when the default repositories are created. When it's true, the default in-memory spaces, space notes and items repositories get no seed, and the default onboarding repository is in-memory, so no stale browser state leaks in. It changes defaults only: passed-in repositories (the Supabase build, tests) are untouched. Wangechi chose this (option a); a second empty demo account (option b) may replace it once Supabase is configured.

- [ ] **Step 1: Write** `src/app/demo-mode.test.ts`: `isEmptyDemo("?demo=empty")` is true; `""`, `"?demo=full"` and `"?x=empty"` are false.
- [ ] **Step 2: Write** `e2e/first-run.spec.ts`:
  - `test("a brand-new account is walked through spaces and saving")`: `goto("/?demo=empty")` at 360×780. "Welcome to Commons" is visible. Follow "Create your first space" and create a space named "Reading". Return via the Spaces tab: the step is named "Create your first space, done", and "Try the deck" is now a link. The in-memory state lives in memory, so navigate in-app and don't reload.
  - `test("skipping hides the checklist")`: `goto("/?demo=empty")`, click "Skip for now", and the heading is gone.
  - `test("the checklist has no axe violations")` at 1280×800 and at 360×780: `goto("/?demo=empty")`, wait for the heading, then `AxeBuilder.analyze()` with no violations.
- [ ] **Step 3: Run** `pnpm exec vitest run src/app/demo-mode.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** `isEmptyDemo` and use it in `AppProviders`' default `useState` initialisers.
- [ ] **Step 5: Run** `pnpm test`, then `pnpm e2e`, but only after checking that port 4173 is free. Expected: all PASS.
- [ ] **Step 6: Commit** `feat(app): open the demo empty with ?demo=empty, and cover the first run end to end (#135)`.

### Task 6: Step 3 ticks from the deck

**Files:**

- Create: `src/features/onboarding/use-mark-deck-tried.ts`, `src/features/deck/SpacePage.onboarding.test.tsx`
- Modify: `src/features/deck/SpacePage.tsx` (three call sites only: `onRelease`, `onOpen`, and the deck's `onLater`)

**Interfaces:**

- Consumes: `useSession` (`session?.userId`), `useOnboarding`, `useMarkOnboarding` (Task 1).
- Produces: `useMarkDeckTried(): () => void`. The returned function records `deckTried` for the signed-in user, at most once: it does nothing while there's no user id, while the state is still loading, or once `deckTriedAt` is set. It never throws, and never blocks the deck action it's called from.

- [ ] **Step 1: Write** `SpacePage.onboarding.test.tsx` with an injected in-memory onboarding repository and an injected signed-in in-memory auth repository, reading the user id from `getSession()`:
  - `it("records the deck as tried on the first release")`: open the demo Design space and click the deck's Release button. `deckTriedAt` is set.
  - `it("records it on keep for later")`: the same flow with the Later button.
  - `it("records it on open")`: the same flow with Open.
  - `it("doesn't overwrite an earlier time")`: pre-mark `deckTried` at a fixed time, release a card, and the time is unchanged.
- [ ] **Step 2: Run** `pnpm exec vitest run src/features/deck/SpacePage.onboarding.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** `useMarkDeckTried`. In `SpaceWorkspace`, call it at the top of `onRelease` and `onOpen`, and pass `onLater` as a function that calls it, then `deck.later`. Change no other SpacePage behaviour.
- [ ] **Step 4: Run** the new test, the existing SpacePage tests (`pnpm exec vitest run src/features/deck`), then `pnpm test`. Expected: all PASS.
- [ ] **Step 5: Extend** `e2e/first-run.spec.ts`'s journey: after step 1, follow "Try the deck", and save a link first if the space needs a card (the empty demo has no items, so do step 2 through Save a link). Click Later on the card, go back to Spaces, and the checklist is gone (all three done). Run `pnpm e2e`, but only after checking that port 4173 is free.
- [ ] **Step 6: Commit** `feat(deck): tick the first-run checklist's deck step from the deck (#135)`.

### Held until #138 merges (now merged: see Task 6)

- Call `useMarkOnboarding({ step: "deckTried" })` from SpacePage's release, later and open handlers.
- The step-3 part of the journey (open a card in the space, back home, step 3 is done, the checklist is gone).
