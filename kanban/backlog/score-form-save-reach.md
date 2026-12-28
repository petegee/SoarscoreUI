# Story — Get the score form and Save higher on a phone

**Status:** Backlog · **Raised:** 2026-12-28 (design review)

## What

At 375 px, more of the score form is on the first screen and Save is easy to
reach:
- the competition header above an entry is one line;
- Save is full-width, and stays in reach without scrolling to the end;
- the form sits higher than the round navigation allows today.

## Why it matters

Serves **C1, C2, S1, S2**. This is the most frequent job. Seen at 375 × 812
with an F5J task: the competition name, class, back link, pilot, round, group
and Previous/Next round take about half of the first screen, and Save is about
a screen further down.

## Before starting

- Round, task, group and spot stay on screen before saving (**C1**).
- Previous/Next round sits under the entry header by the owner's request
  (`entry-round-nav.md`). Ask before moving it.
- A sticky Save must sit above the bottom tab bar and must not cover a focused
  field with the keyboard open. Check on a real phone.
- The Score route shares the form (`src/score/EntryCapture.tsx`).
