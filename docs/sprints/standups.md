# Sprint 2 standups

Format: Yesterday / Today / Blockers.

Entries from 2026-12-11 onward were reconstructed on 2026-12-15 from merged PRs and closed issues, because no standup was written on those days. Dates are local time (UTC−5).

## 2026-12-10 - Wangechi

- **Yesterday:** Built the app shell (#26) and reviewed the PRD update against the issues: closed #46, added #81 (DECK-5 list view), and updated #41, #43, #44, #45, #47 and #52.
- **Today:** Sync the new design canvas and build its screens against Sprint 1 and 2 issues.
- **Blockers:** Sprint 1 ended 2026-12-08 with its issues still open; they need to roll over or close.

## 2026-12-11 - Wangechi

- **Yesterday:** Synced the design canvas.
- **Today:** Merged the app shell (#86), the PRD rules and sprint docs (#88), the capacity ADR (#89) and the interface built from the canvas (#94).
- **Blockers:** Sprint 1 and 2 issues still open until checked against #94.

## 2026-12-11 - Collins

- **Yesterday:** Schema work for #23.
- **Today:** Merged the schema additions (#84), the save endpoint (#91) and item notes (#93).
- **Blockers:** None recorded.

# Sprint 3 standups

## 2026-12-12 - Wangechi

- **Yesterday:** Interface from the canvas (#94) merged.
- **Today:** Closed the Sprint 1 and 2 issues #94 delivered: #29, #38, #41, #43, #45, #47, #49, #53, #54 and #81.
- **Blockers:** Nothing reads or writes Supabase yet; the app runs on in-memory repositories.

## 2026-12-12 - Collins

- **Yesterday:** Save endpoint (#91) and item notes (#93) merged; closed #40.
- **Today:** Schema review follow-ups (#85).
- **Blockers:** None recorded.

## 2026-12-13 - Wangechi

- **Yesterday:** Closed the issues #94 delivered.
- **Today:** Agreed the split with Collins: database and Supabase repositories to Collins, interface, contracts and wiring to Wangechi. Merged the shared auth contract (#96) and sign-up and sign out (#101).
- **Blockers:** None recorded.

## 2026-12-13 - Collins

- **Yesterday:** Schema review follow-ups.
- **Today:** Merged the schema matched to the canvas build (#95), the review follow-ups (#97), the ADR follow-ups (#99) and the Supabase spaces repository (#100).
- **Blockers:** None recorded.

## 2026-12-14 - Wangechi

- **Yesterday:** Auth contract and sign-up (#96, #101).
- **Today:** Route guard and password recovery (#108), installable app, Android share target and bookmarklet (#113), swipe gestures (#114), shared spaces: invite, attribution and leave (#117), item notes kept in the space note (#120, #138), embeds and gone items (#131), and adding feeds (#132).
- **Blockers:** #103, #105 and #106 were reverted (#107) until they were tested; re-landed the same day as #108, #113 and #114.

## 2026-12-14 - Collins

- **Yesterday:** Supabase spaces repository (#100).
- **Today:** Reverted the untested auth, capture and deck PRs (#107), resolved the #91 and #93 review follow-ups (#102), sign-in through Supabase (#115) and the Supabase items repository (#127).
- **Blockers:** None recorded.

## 2026-12-15 - Wangechi

- **Yesterday:** Auth, capture, deck, sharing, embeds and feeds merged.
- **Today:**
  - Features: shared-space sync (#136), grid view (#155), first-run checklist (#156), unsaved-note warning (#149, #187), note visibility on first invite (#150), who added an item (#162), iPhone shortcut setup (#173), notification switches (#196, #205) and creating a shared space (#203).
  - Quality: embed and timer tests (#139, #140), http(s)-only URLs (#177), Supabase wiring guard (#185), Feeds hidden until it has a backend (#175), test timeouts (#174, #186).
  - Look and deploy: theme (#137), app icons (#165), first-deploy UI fixes (#202).
  - Tooling: Claude Code hooks, agents and pr-gate skill (#154, #167).
- **Blockers:** Component tests time out on a busy machine (#176, still open). A merge commit on #169 broke linear history, so the work was rebuilt as #185. Parallel e2e runs clash on port 4173, so runs now go one at a time.

## 2026-12-15 - Collins

- **Yesterday:** Supabase sign-in and items repository.
- **Today:** Supabase for spaces and items in the app (#142), item notes in the database (#144), the Supabase sharing repository (#159), space notes through Supabase (#163), MCP servers (#161), the RSS settings cleanup (#179), Google sign-in return (#171), feeds in Supabase (#206) and profile name and email (#207).
- **Blockers:** Dependabot database jobs failed on Docker rate limits and port clashes; a re-run passed.
