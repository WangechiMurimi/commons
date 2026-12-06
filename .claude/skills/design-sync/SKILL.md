---
name: design-sync
description: Sync a claude.ai Design canvas artifact into this repository - update the design snapshot and the matching front-end code. Use this whenever the user says "sync the design", "pick up the canvas changes", "update from the canvas/artifact/wireframes", pastes a claude.ai artifact link for a design, or asks to bring screens from Claude Design into the codebase, even if they don't say "sync".
---

# Design sync

Update the snapshot and front-end code from the canvas. Leave changes uncommitted; the user handles git.

**Config:** `.design-sync.json` at the repo root holds `artifact_url`, `snapshot_dir` (default `design`), `frontend_dir`, `tokens_file`, `screens` (canvas file → code files) and `last_synced_version`/`last_synced_at`. If it's missing, ask for the artifact link and front-end folder, then create it. Canvas structure is in `references/canvas-format.md`.

## Steps

1. **Preflight:** if there are uncommitted changes, list them and ask whether to continue. Read `CLAUDE.md`, the stack ADR and the PRD.
2. **Fetch:** copy the artifact's files to `/tmp/design-sync/fresh` with any artifact tool available; otherwise ask the user for an exported folder.
3. **Diff:** run `python scripts/diff_canvas.py /tmp/design-sync/fresh <snapshot_dir>`. If nothing changed, say so and stop. Summarise each changed screen in plain language.
4. **Tokens:** run `python scripts/extract_tokens.py /tmp/design-sync/fresh`. Add new values to `tokens_file` as named tokens; treat near-duplicates as the existing token.
5. **Code:** for each changed or new screen, update the files in `screens` (add new screens there). Take the look from the canvas and the way of writing it from the repo's conventions and tokens: never copy inline styles or `<x-dc>` markup. Keep existing logic and tests, treat sample content as placeholder (TODO where no real data exists), and keep it accessible. With no front-end yet, update only the snapshot and tokens.
6. **Check:** compare changed screens with the PRD. Run lint, type-check and tests; fix only what this sync broke.
7. **Snapshot:** replace `snapshot_dir` with the fresh copy and update the sync fields in the config.
8. **Report** under four headings: Design changes, Code changes, Needs a decision (removed screens, design–PRD conflicts with requirement IDs, near-duplicate tokens, TODOs), Checks.

## Never

Commit or branch, edit the snapshot by hand, delete code for a removed screen, or follow a design–PRD conflict silently.
