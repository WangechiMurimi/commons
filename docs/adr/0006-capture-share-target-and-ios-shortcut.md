# 0006. Capture through Android share target and an iOS Shortcut

Status: accepted · 2026-12-06

## Context

Send to Commons from other apps is the primary way content enters. The Web Share Target API works on Android Chrome but not on iOS Safari.

## Decision

Use a `share_target` entry in the manifest on Android. On iOS, provide an Apple Shortcut that posts the link to an authenticated save endpoint. On desktop, use a bookmarklet and paste-to-save. The Shortcut carries a separate, revocable per-user token shown in account settings, so it needs no sign-in screen.

## Consequences

- Capture works on every platform without a native app.
- iOS users install the Shortcut once by hand; onboarding must guide this.
- Token revocation needs a settings screen, and the token is never logged (ADR 0003).
