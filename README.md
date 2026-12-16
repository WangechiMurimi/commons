# Commons

[![CI](https://github.com/WangechiMurimi/commons/actions/workflows/ci.yml/badge.svg)](https://github.com/WangechiMurimi/commons/actions/workflows/ci.yml)

A read-later web app for content from across the social web. Save links as you browse, sort them into your own spaces, and work through them in a finite card deck. Items expire if you never open them, so nothing piles up.

**Live:** [mycommons.netlify.app](https://mycommons.netlify.app) · **Status:** pre-MVP

## Contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Testing](#testing)
- [Deployment](#deployment)
- [Security](#security)
- [Contributing](#contributing)
- [Documentation](#documentation)
- [Team](#team)
- [License](#license)

## Features

- **Capture:** save from the Android share sheet, a desktop bookmarklet, or by pasting a link. An iPhone Shortcut is coming; its setup page is in Settings. Pick a space and, if you like, add a note.
- **Spaces:** your own categories, each with a running written note that autosaves.
- **Card deck:** a space's items one card at a time, most urgent first. Swipe right to read later, left to let go, or tap to open. Every gesture has a button and keyboard equivalent, and a grid view shows the same items.
- **Lifecycle:** each item has a timer. Finished, released and expired items wait in "Let go" for 30 days, where they can be restored. Unfinished items go to an in-progress shelf of eight.
- **Inline embeds:** videos and podcasts from supported providers play inside the card; anything else shows as a link card. Commons stores links and notes, never the content.
- **Shared spaces:** invite people by single-use link. Each item shows who added it, and progress is per member.
- **Installable:** add it to your home screen or desktop as a progressive web app.

Feed subscriptions and push notifications are in progress. Scope and user stories live in the [PRD](docs/prd.md).

## Tech stack

| Layer      | Choice                                                                  |
| ---------- | ----------------------------------------------------------------------- |
| UI         | React 19, React Router, Vite                                            |
| Language   | TypeScript (strict, `noUncheckedIndexedAccess`)                         |
| Styling    | Tailwind CSS v4 with `@theme` tokens, shadcn/ui (Radix)                 |
| Data       | TanStack Query over feature repositories                                |
| Validation | Zod at every trust boundary                                             |
| Backend    | Supabase: Postgres with row-level security, Auth, Edge Functions (Deno) |
| Tests      | Vitest, Testing Library, Playwright, axe, pgTAP                         |
| Hosting    | Netlify                                                                 |
| Tooling    | pnpm, ESLint, Prettier, Lefthook, Dependabot                            |

## Architecture

```mermaid
flowchart LR
  subgraph capture["Capture"]
    share["Android share sheet"]
    bookmarklet["Bookmarklet or pasted link"]
    shortcut["iPhone Shortcut"]
  end

  subgraph spa["React SPA on Netlify"]
    ui["Pages and components"]
    hooks["TanStack Query hooks"]
    repo["Feature repository interface<br/>(Zod-validated)"]
    memory["In-memory repository<br/>(demo data)"]
    supaRepo["Supabase repository"]
    ui --> hooks --> repo
    repo --> memory
    repo --> supaRepo
  end

  subgraph supabase["Supabase"]
    auth["Auth<br/>(password, Google)"]
    api["Database API and functions"]
    edge["Edge Function<br/>save-item"]
    db[("Postgres<br/>row-level security")]
    api --> db
    edge --> db
  end

  embeds["Embed providers<br/>(sandboxed iframes)"]

  share --> ui
  bookmarklet --> ui
  shortcut -.->|"planned: HTTPS + user token"| edge
  supaRepo --> auth
  supaRepo --> api
  ui -.->|"on tap"| embeds
```

- Each feature in `src/features/<name>/` owns its Zod schema, repository interface, hooks, pages and colocated tests.
- Every repository has an in-memory implementation and a Supabase one, and one contract test suite runs against both. Without Supabase settings the app runs on the in-memory demo data.
- Access control lives in Postgres row-level security (`user_id = auth.uid()`), never only in the client.
- Server-side work runs in Supabase Edge Functions, such as `save-item`, the authenticated save endpoint the iPhone Shortcut will call.

Decisions and their reasons are recorded as [architecture decision records](docs/adr/).

```
src/
  app/              routes, providers, repository wiring
  components/ui/    shadcn components (generated)
  features/<name>/  schema, repository, hooks, pages, tests
  lib/              shared utilities and the Supabase client
e2e/                Playwright journeys and accessibility checks
supabase/           migrations, seed data, pgTAP tests, Edge Functions
docs/               PRD, ADRs, design spec, sprint docs
```

## Getting started

### Prerequisites

- Node 26 (see `.nvmrc`)
- pnpm (version pinned in `package.json` through `packageManager`; run `corepack enable`)
- [Gitleaks](https://github.com/gitleaks/gitleaks), required by the pre-commit hook: `winget install Gitleaks.Gitleaks` (Windows) or `brew install gitleaks` (macOS)
- Optional, for the real backend: [Docker](https://www.docker.com/) and the [Supabase CLI](https://supabase.com/docs/guides/cli)

### Run with demo data

```sh
git clone https://github.com/WangechiMurimi/commons.git
cd commons
pnpm install
pnpm dev
```

Open the printed local URL. With no Supabase settings, the app uses in-memory repositories seeded with demo spaces.

### Run against local Supabase

```sh
supabase start             # starts Postgres, Auth and the API in Docker
supabase db reset          # applies migrations and seed.sql
supabase functions serve   # serves the Edge Functions
```

Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from `supabase status`. Never commit `.env.local`, and never put a service-role key in a `VITE_` variable: those are bundled into the client.

## Scripts

| Command              | What it does                                   |
| -------------------- | ---------------------------------------------- |
| `pnpm dev`           | Start the Vite dev server                      |
| `pnpm build`         | Type-check and build to `dist/`                |
| `pnpm preview`       | Serve the production build                     |
| `pnpm test`          | Run unit and component tests once              |
| `pnpm test:watch`    | Run tests in watch mode                        |
| `pnpm test:coverage` | Run tests with a coverage report (70% minimum) |
| `pnpm e2e`           | Run Playwright journeys and axe checks         |
| `pnpm lint`          | Lint with ESLint                               |
| `pnpm typecheck`     | Type-check with `tsc -b`                       |
| `pnpm format:check`  | Check formatting with Prettier                 |
| `supabase test db`   | Run pgTAP database tests (local Supabase)      |

## Testing

| Layer         | Tool                     | Covers                                                  |
| ------------- | ------------------------ | ------------------------------------------------------- |
| Schema, logic | Vitest                   | Zod parsing and the repository contract                 |
| Components    | Vitest + Testing Library | Rendering, user events, loading, error and empty states |
| Journeys      | Playwright               | One happy path per user story                           |
| Accessibility | `@axe-core/playwright`   | Every page in each state, against WCAG 2.2 AA           |
| Database      | pgTAP                    | Access policies, constraints, triggers and functions    |

Before the first e2e run, install the browser with `pnpm exec playwright install chromium`. The Supabase contract suites run when `SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY` and `SUPABASE_TEST_SERVICE_ROLE_KEY` are set from `supabase status`; otherwise they skip.

## Deployment

- **Production:** Netlify builds and deploys `main` to [mycommons.netlify.app](https://mycommons.netlify.app) (`netlify.toml`).
- **Previews:** every pull request gets a Netlify deploy preview, linked from the PR.
- **Database:** migrations in `supabase/migrations/` are pushed to the hosted Supabase project with the Supabase CLI.
- **Configuration:** the client reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from Netlify environment variables.

## Security

- **Access control:** row-level security on every table, covered by pgTAP tests.
- **Input validation:** Zod schemas at every trust boundary; database writes go through parameterised functions.
- **Embeds:** sandboxed iframes, limited to listed providers by the Content Security Policy in `public/_headers`.
- **Secrets:** kept in `.env.local` and Netlify environment variables, never in the repository.
- **Dependencies:** Dependabot updates, plus dependency audit, secret scanning and CodeQL in CI.

Please report a vulnerability privately to the maintainers rather than in a public issue. Security controls are mapped to the OWASP Top 10 in [AGENTS.md](AGENTS.md).

## Contributing

1. Open or pick a GitHub issue; every change links to one.
2. Branch from `main` as `type/<issue>-<short-description>`, for example `feat/201-rename-ui`.
3. Write the test first, then the code. Commit with [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary (#issue)`.
4. A change is done when `pnpm typecheck && pnpm lint && pnpm test` pass, plus `pnpm e2e` when pages change and `supabase test db` when `supabase/` changes.
5. Open a pull request against `main` that links the PRD user story it serves. It needs one approval and green CI, and is merged with rebase-and-merge.

Lefthook runs Prettier, ESLint and a Gitleaks secret scan on staged files at commit time. Full conventions are in [AGENTS.md](AGENTS.md).

## Documentation

| Document                         | Contents                                        |
| -------------------------------- | ----------------------------------------------- |
| [docs/prd.md](docs/prd.md)       | Product requirements, glossary, user stories    |
| [docs/adr/](docs/adr/)           | Architecture decision records                   |
| [docs/DESIGN.md](docs/DESIGN.md) | Design specification                            |
| [docs/sprints/](docs/sprints/)   | Sprint planning and standups                    |
| [AGENTS.md](AGENTS.md)           | Stack, architecture rules, testing, conventions |

## Team

- Wangechi Murimi ([@WangechiMurimi](https://github.com/WangechiMurimi)): interface, contracts and app wiring
- Collins Kibet ([@Collins-Kibet-2024](https://github.com/Collins-Kibet-2024)): database and Supabase repositories

## License

[MIT](LICENSE) © 2026 Wangechi Murimi and Collins Kibet.
