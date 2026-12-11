---
name: design-sync
description: Sync a claude.ai Design canvas artifact into this repository - update the design snapshot and the matching front-end code. Use this whenever the user says "sync the design", "pick up the canvas changes", "update from the canvas/artifact/wireframes", pastes a claude.ai artifact link for a design, or asks to bring screens from Claude Design into the codebase, even if they don't say "sync".
---

# Design sync

Brings changes made on a claude.ai Design canvas into the repo in one pass: snapshot the canvas, work out what changed since the last sync, and update the front-end to match. The user should not have to tell you where to look or what to change. The user handles branches, commits and pull requests.

## Files this skill relies on

- `.design-sync.json` at the repo root (tracked): where things live and what was last synced. It never holds the canvas link.
- `.design-sync.local` at the repo root (untracked, ignored by the `*.local` rule): the canvas link, as `{"artifact_url": "…"}`. The link carries a share key, so it must never reach git, issues, pull requests or reports.
- `design/` (or the configured `snapshot_dir`): the internal copy of the wireframes, taken at the last sync. Never edit it by hand; only this skill writes it.
- `scripts/diff_canvas.py`: compares a fresh copy of the canvas with the snapshot.
- `scripts/extract_tokens.py`: pulls colours, fonts and sizes out of the screens.
- `references/canvas-format.md`: how canvas files are structured. Read it the first time you work with a canvas in a session.

## Step 0: Preflight

1. If the working tree has uncommitted changes, list the changed files and ask whether to continue, so design changes don't get mixed into unrelated work.
2. Read `.design-sync.local` for the canvas link. If it doesn't exist, ask the user for the link and create it. Confirm it is ignored with `git check-ignore .design-sync.local`; if it isn't, stop and tell the user. If `.design-sync.json` still has an `artifact_url` key, move the value into `.design-sync.local` and delete the key.
3. Read `.design-sync.json`. If it doesn't exist, ask for the front-end source directory, then create it:

```json
{
  "snapshot_dir": "design",
  "frontend_dir": "src",
  "tokens_file": "src/styles/tokens.css",
  "screens": {},
  "last_synced_version": null,
  "last_synced_at": null
}
```

`screens` maps each canvas file to the code it becomes, for example `"Deck.dc.html": ["src/routes/space/[id]/review.svelte", "src/lib/components/Card.svelte"]`. Fill it in as screens are first implemented.

4. Use the canvas for what each screen should look like, and the repo's conventions for how to write it. Don't copy the canvas's inline styles into the code.

## Step 1: Fetch the canvas

Copy the artifact's files into a temporary folder (for example `/tmp/design-sync/fresh`), keeping the canvas's own folder structure (`canvas.json` and the `.dc.html` screens). Use whatever tool this session has for reading a claude.ai artifact by link. If none is available, ask the user to export the artifact and give you the folder path. Note the artifact's version if the tool reports one.

## Step 1b: Baseline (first sync, or a new canvas)

Take a baseline when `snapshot_dir` is empty, or when the link in `.design-sync.local` points at a different canvas from the one the snapshot was taken from (the user says so, or `canvas.json` shares no screens with the snapshot):

1. Replace `snapshot_dir` with the fresh copy: this is the internal copy of the wireframes that later syncs compare against.
2. Treat every screen as added, and go to Step 3. Screens only in the old snapshot count as removed (see Step 4).

Otherwise continue with Step 2, so that only what changed since the internal copy gets built.

## Step 2: Find what changed

Run:

```bash
python scripts/diff_canvas.py /tmp/design-sync/fresh <snapshot_dir> --json /tmp/design-sync/diff.json
```

It reports screens added, removed, renamed in the board titles, reordered and changed, with a text diff for each changed screen. If nothing changed, tell the user and stop.

For each changed screen, read the diff and the fresh file, and write a plain-language summary per screen: what moved, what text changed, what was added or removed, which colours or sizes changed. These summaries go in the report (Step 7).

## Step 3: Tokens

Run:

```bash
python scripts/extract_tokens.py /tmp/design-sync/fresh --json /tmp/design-sync/tokens.json
```

Compare the result with `tokens_file`. Add new values as named tokens rather than hard-coding them in components. When a value is very close to an existing token (for example `#1F6F5D` beside `#1F6F5C`), treat it as the existing token and mention it in the report.

## Step 4: Update the front-end

For each changed or added screen:

1. Find its code through `screens` in the config. For a new screen, choose where it belongs using the repo's routing and component conventions, then add it to `screens`.
2. Translate the design into the stack's idioms: its components, its styling approach and the tokens. Do not paste the canvas's inline styles or its `<x-dc>` markup into the app.
3. Keep existing behaviour, data loading and tests. The canvas shows layout and states; it doesn't define logic.
4. Treat sample content in the canvas (names, titles, counts, dates) as placeholder. Wire real data where the code already has it; otherwise leave a clear TODO.
5. Keep the app accessible even where the mockup is not: labelled controls, keyboard support, button equivalents for gestures, sufficient contrast.

For a removed screen, don't delete code. List it in the report under "Needs a decision".

If the repo has no front-end yet (the stack isn't chosen), update only the snapshot and tokens, and say so in the report.

## Step 5: Check against requirements

If the repo has a PRD or user stories, check each changed screen against the requirements for its area. When the design and the requirements disagree, follow neither silently: implement the design, and list the conflict under "Needs a decision" with the requirement's ID.

If `AGENTS.md` has a "Build phase" section, the canvas wins: implement the design, append each conflict as a row in `docs/design-prd-backlog.md` (topic, canvas, PRD with requirement ID), and don't stop for it. In the report, only count the new rows.

Run the project's lint, type-check and tests. Fix what this sync broke. Don't fix unrelated failures; mention them.

## Step 6: Update the snapshot and config

Replace `snapshot_dir` with the fresh copy, exactly as fetched. Set `last_synced_version` and `last_synced_at` in `.design-sync.json`.

## Step 7: Report

Leave all changes uncommitted on the current branch, and tell the user what changed using this format, ready to reuse in a commit message or pull request:

```markdown
## Design changes

<one short section per changed screen: what changed, in plain language>

## Code changes

<files changed per screen, and new tokens>

## Needs a decision

<removed screens, design–requirement conflicts, near-duplicate tokens, placeholders left as TODO — or "None">

## Checks

<lint, type-check and test results>

Synced from the design canvas (version <version>).
```

Name screens by file (for example `Main.dc.html`); never include the canvas link.

## Never

- Create branches, commit, push or open pull requests; the user does this.
- Put the canvas link in a tracked file, commit message, pull request, issue or report.
- Edit the snapshot by hand, or sync without updating it.
- Delete code because a screen disappeared from the canvas.
- Copy inline canvas styles into components.
