# Story — Recover from a failed sign-in (shell)

**Status:** Backlog · **Raised:** 2026-12-24 (Facebook sign-in set-up;
`link-sign-in.md`)

## What

Two gaps on the "Couldn't sign you in" screen:

1. **A failed return leaves its address behind.** Auth0's `error`, `code` and
   `state` stay in the URL. Reloading then shows "Invalid state" in place of
   the real reason. "Sign in again" passes that URL on as `returnTo`
   (`src/auth/Auth0Session.tsx`), so a later reload fails even after a good
   sign-in. Reproduced on the deployed app on 2026-12-24.
2. **A person told to ask an organiser has nothing to give them.** Linking a
   sign-in needs its user ID, which today only someone with access to Auth0
   can look up. The screen could show the person their own.

## Why it matters

Everyone signs in before they can do any job, so this sits in front of all of
them, first C1 on a phone, where tabs reload often.

## Before starting

- Two sign-ins on 2026-12-23 succeeded at Auth0, seconds after signing out,
  but the app never exchanged the code and showed "Invalid state". Gap 1
  doesn't explain those. Signing in, out and in again against faked services
  didn't reproduce it.
- Decide whether showing a user ID on screen is acceptable. It is an
  identifier, not a secret.
