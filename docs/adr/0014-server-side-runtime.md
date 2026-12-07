# 0014. Server-side runtime for endpoints, fetching and jobs

Status: proposed · 2026-12-06

## Context

The SPA cannot do everything itself. Four needs require server code:

- **Save endpoint** (#28): the iOS Shortcut and the bookmarklet post links to an authenticated URL (ADR 0006).
- **Fetching** (#33, #62): oEmbed, Open Graph and feed requests are blocked by CORS in the browser, and feed XML is untrusted input.
- **Scheduled jobs** (#50, #64): expiry, permanent deletion and feed refresh must run without the app open, per user time zone (ADR 0008).
- **Web push sending** (#68).

ADR 0011 stores data in Supabase. The previous plan put the server code in Hono on Netlify functions, but that choice no longer has an ADR and was made before the shared-space and lifecycle model.

## Options considered

- **Supabase Edge Functions and `pg_cron`.** Endpoints and fetching run as Edge Functions (Deno). Expiry and deletion run as SQL on a schedule inside Postgres.
- **Hono on Netlify functions and scheduled functions.** Node and TypeScript in this repo. The functions reach Postgres with a service-role key held in Netlify.
- **Split.** Hono on Netlify for endpoints and fetching, `pg_cron` for expiry and deletion.

## Decision

Supabase Edge Functions and `pg_cron`. Netlify hosts the SPA only.

- One backend to deploy and secure. The service-role key stays inside Supabase and is never copied to Netlify.
- Edge Functions verify the caller's Supabase JWT and can query as that user, so RLS still applies to the save endpoint.
- Expiry and deletion are row updates, so they run best next to the data as scheduled SQL.
- ADR 0001 already brings local Supabase, so functions run locally with the same CLI.

Revisit if Deno compatibility blocks the feed parser or the web push library, or if a job outgrows the Edge Function time limits. The split option is the fallback.

## Consequences

- AGENTS.md changes when this is accepted: remove the Hono row and the Netlify scheduled functions row from the planned table, and cite this ADR.
- A second runtime (Deno) sits beside the Node toolchain, so shared Zod schemas must import cleanly in both.
- Function tests need the Supabase CLI or a mocked client. The contract-suite rule in AGENTS.md still applies to repositories.
- Time zones are handled in SQL, so job tests need a mocked clock (ADR 0008).
