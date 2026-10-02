# Story — App shell and role-aware navigation

**Status:** Backlog · **Raised:** 2026-10-02 (split from
`sign-in-and-identity.md`, which had no areas to navigate to)

## What

The frame every area lives in:
- TanStack Router routes for Organise, Score and Results;
- the Mantine UI kit, with a phone-first layout;
- navigation that shows each person what they may use:
  - Organise for `Organiser`;
  - Score for competitions whose capture policy admits them (organisers
    always pass);
  - Results for everyone signed in.

## Why it matters

Each area story (`competition-setup.md`, `score-capture.md`,
`results-and-standings.md`) needs a place to live and a way in. Roles come
from `/who-am-i` and capture policy from `/competitions`, never from the
token (`docs/architecture.md` §6).

## Before starting

- **Builds on** `sign-in-and-identity.md`, which provides the session (the
  person, their roles and sign-out).
- Read `docs/architecture.md` §4 (areas) and §6.
- **Laws 5 and 6:** navigation never gates on time or order. It hides only
  what policy refuses.
