# 0004. Build Commons as an installable web app

Status: accepted · 2026-12-06

## Context

Commons must be a web app. Capture from other apps and push notifications both need more than a website.

## Decision

Ship a progressive web app with a manifest and service worker, installable on Android, iOS and desktop.

## Consequences

- One codebase for every platform, with no app store review.
- Share-sheet capture and push work only once the app is installed, so onboarding must prompt installation.
- iOS limits what a web app can do (see ADR 0006).
