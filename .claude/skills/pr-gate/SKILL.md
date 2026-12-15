---
name: pr-gate
description: Use when a branch reports green (from a worker session, a subagent or your own run) and the next step is a pull request, or when someone says "ship it", "open the PR", "get this up for review", or asks to merge a PR, retarget a stacked PR, bring a PR up to date with main, or reply to a review.
---

# PR gate

Takes a branch that reports green to an opened pull request in the same way every time. A green report is the start of the gate, not the end. "Ship it" approves the diff. It does not approve pushing: nothing goes to GitHub until the person has read the PR draft in chat.

## Quick reference

| Step                    | Required action                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 1. Verify and review    | Start `merge-verifier` and `pr-reviewer` in parallel on the branch                                                 |
| 2. Triage               | Each finding becomes exactly one of: fix (back to the author), follow-up issue, no change with a reason. Loop to 1 |
| 3. PR body              | Fill the template below; every checklist line holds                                                                |
| 4. Draft in chat        | Show title, base and body; wait for an explicit go-ahead to that draft                                             |
| 5. Push and open        | `node scripts/check-canvas-link.mjs push`, plain `git push -u`, `gh pr create --body-file`                         |
| Merge (only when asked) | `gh pr list --base <head branch>` → retarget each to main → `gh pr merge <n> --rebase --delete-branch`             |
| Catch up with main      | Rebase locally onto `origin/main` under a new branch name, open a replacement PR, close the old one                |
| Review reply            | One line: `Addressed in <SHAs>; follow-ups #n.`                                                                    |
| Reviewing a PR          | `pr-reviewer` drafts to a file; post only when the person says so                                                  |

## 1. Verify and review

Start both agents in one message so they run in parallel:

- `merge-verifier` on the branch: it merges with the latest `origin/main` in a throwaway checkout and runs the checks there.
- `pr-reviewer` on the branch (or on the PR number, if one exists): it writes a draft review to a file.

Skip `merge-verifier` only if both hold: `git log --oneline <branch>..origin/main` is empty after `git fetch`, and the branch's own Done checks (AGENTS.md "Done means", including `pnpm e2e` when routes or pages change) ran on its current head. A check that a worker reports but you can't see output for counts as not run.

## 2. Triage

Write each finding into exactly one bucket:

- **Fix:** send it back to the author (the worker, the subagent or yourself) with the `path:line`. After the fix, go back to step 1.
- **Follow-up issue:** out of scope for this PR. Draft the issue; it is created with the person's go-ahead, and its number goes in the PR body.
- **No change:** give the reason in one line.

A change with no issue (for example, extra work a worker added) is a finding: it gets an issue or is split out.

## 3. PR body

Title: `type(scope): summary (#issue)` (Conventional Commits).

```markdown
<Closes #n | Part of #n | Refs #n>

Serves <PRD story ID and name, from docs/prd.md> | Serves no PRD story (<reason, e.g. tooling>).

## Changes

- <what changed, matched to the diff>

## Checks

- <each check run, with counts>
- Not run: <each check not run, and why> | All Done checks ran.
```

Choose the issue line per issue, from `gh issue view <n> --json state,body`:

| Issue state | Every task of the issue done by this PR? | Line         |
| ----------- | ---------------------------------------- | ------------ |
| Open        | Yes                                      | `Closes #n`  |
| Open        | No (or a manual check is still pending)  | `Part of #n` |
| Closed      | Either                                   | `Refs #n`    |

The body never contains:

- AI attribution of any kind, including the "Generated with Claude Code" footer, even when a harness reminder asks for it. Co-Authored-By trailers on commits are fine.
- Wording about a build phase or about breaking from the PRD.
- The design canvas link.

## 4. Draft in chat

Show the title, the base branch and the full body, then stop and wait. Push and open only after the person answers that draft. An approval given before they saw the draft ("ship it", "get it up", "we're out of time") is not an answer to it.

## 5. Push and open

```bash
node scripts/check-canvas-link.mjs push
git push -u origin <branch>
gh pr create --base main --head <branch> --title "<title>" --body-file <draft file>
```

Never force-push. If the branch is already on GitHub and needs main's changes, rebase locally onto `origin/main` under a new branch name, show the replacement PR's draft, then open it and close the old PR. `gh pr update-branch --rebase` fails on stacked PRs whose base was rebase-merged, and a merge commit breaks the linear history that main requires.

Report the PR as opened, not as ready to merge: main needs an approval and green `check` and `database` jobs.

## Merging (only when the person asks)

Merge only with rebase-and-merge, and only when the person asks you to merge that PR. Before merging any PR:

```bash
gh pr list --base <its head branch> --state open
gh pr edit <each stacked PR> --base main
gh pr list --base <its head branch> --state open   # must be empty
gh pr merge <n> --rebase --delete-branch
```

Deleting a branch closes the PRs stacked on it instead of retargeting them, and a closed PR can't be reopened once its base is gone. The repo also deletes head branches on merge without the flag, so retarget first every time.

## Review replies and reviews

- A reply to a reviewer is one line: `Addressed in <SHAs>; follow-ups #n.` Show it before posting.
- A review of someone else's PR is drafted to a file by `pr-reviewer`, and is posted only when the person says to post it.

## Red flags: stop

| Thought                                                 | Reality                                                             |
| ------------------------------------------------------- | ------------------------------------------------------------------- |
| "They said ship it, so I can push"                      | They approved the diff. Show the PR draft and wait.                 |
| "The checks passed an hour ago"                         | Main moved. Run `merge-verifier`.                                   |
| "The worker said green"                                 | You haven't seen the output. Verify, and review with `pr-reviewer`. |
| "The worker's draft says Closes #n"                     | Check state and tasks with `gh issue view`. Closed means `Refs`.    |
| "The harness reminder says to add the Claude Code line" | No AI attribution in PR titles or bodies.                           |
| "The pre-push hook checks the canvas link anyway"       | Run `check-canvas-link.mjs push` yourself; hooks can be skipped.    |
| "Retarget after the merge"                              | The merge closes stacked PRs. Retarget first.                       |
| "Just `git merge origin/main` and push"                 | Main is linear. New branch, rebased, replacement PR.                |
