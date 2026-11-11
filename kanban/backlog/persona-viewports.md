# Story — Viewport rule by persona (Shell)

**Status:** Backlog · **Raised:** 2026-11-11 (UX review against
`docs/jobs-to-be-done.md`)

## What

Replace "Phone first: check every screen at 375 px wide" with a rule by
persona:

- **Competitor, Scorer and Results screens** are designed at 375 px; that is
  their main check.
- **Organiser and Contest Director screens** are designed at about 1280 px.
  At 375 px they must still be usable: no sideways page scroll, every action
  reachable.

Update CLAUDE.md ("Code conventions", "Definition of done"), the `ui-review`
checklist (`U1`), and `docs/architecture.md` §4 to match.

## Why it matters

`docs/jobs-to-be-done.md`: competitors almost always use a phone; organisers
and CDs mostly a laptop. One phone-first rule makes the director's screens
phone-shaped (the Day board is a stack of cards) and gives them no reason to
use a laptop's width for D1–D8 and O2–O6.

## Before starting

- **Owner approval.** CLAUDE.md and `docs/` change; the owner agrees the
  wording first.
- **Lands before** `director-shell-run-the-day.md` and
  `director-prepare-and-draw.md`, which are checked against it.
- **Related:** `installable-app.md` (home-screen install for C1), worth
  taking with `competitor-shell.md`.
- **End-to-end:** none, because it changes conventions, not screens. Check
  whether the e2e phone project needs a desktop counterpart for director
  journeys.
