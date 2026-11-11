# Story — Prepare as settings pages, and a wide Draw (Organise)

**Status:** Backlog · **Raised:** 2026-11-11 (UX review against
`docs/jobs-to-be-done.md`)

## What

The director shell's Prepare and Draw sections, designed for a laptop.

- **Prepare as a settings layout:** a sub-menu on the left, a form on the
  right, replacing the one long Setup page.
  - **Details & settings:** parameters, tapes, capture policy and
    back-to-back, keeping the one-Save settings exception (law 5).
  - **Field:** the competitors as a table, with sorting, inline withdraw,
    and adding people or a pilot group's members (one
    `register-competitor` each).
  - **Teams & protection groups.**
- **The draw panel leaves Setup**; the Draw section is its one home.
- **Draw uses the width:** the matrix and diagnostics side by side, with
  Accept and Reject next to the evidence.

## Why it matters

Serves **O2, O3, O4, O5, O6, O7** (Organiser). The organiser works at a
desk, days before, with time to think. Today Setup is about nine panels on
one scroll, separated by dividers, mixing registering the field with
configuring the rules, and its draw panel duplicates the Draw page.

## Before starting

- **Depends on** `director-shell-run-the-day.md` (the sidebar).
- **Settings exception** (CLAUDE.md law 5; LADR-0001): one Save per settings
  page, one command per changed setting, refusals against their own setting.
  Splitting the page must keep that per page.
- **Pilot groups:** `kanban/deferred-decisions.md` "No 'enter the whole
  pilot group' button" still holds.
- **Draft state.** `CompetitionSetupPage.tsx` holds parameter drafts across
  panels (`paramDrafts`, shared with `DrawPanel`); work out where each draft
  lives once the panels are separate pages.
- **End-to-end:** `e2e/organiser-day.spec.ts` and `e2e/pilot-groups.spec.ts`
  drive setup; decide at start.
