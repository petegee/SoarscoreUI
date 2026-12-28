# Story — Get the score form and Save higher on a phone

**Status:** Blocked (awaiting the owner's real-phone keyboard check; built and merged, PR #49) · **Raised:** 2026-12-28 (design review)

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

## Plan

- **WI-1 — one-line competition header on entry routes.** `CompetitionLayout`:
  below `sm`, on the own-entry, Score pilot and dummy routes, the header is the
  competition name on one line (truncated), without class, location and dates.
  On those routes an organiser's "Enter my scores" link is hidden below `sm`
  too: the bottom bar's Enter tab goes to the same page. Other pages' headers,
  and this header from `sm` up, are unchanged.
- **WI-2 — a shorter entry header.** `EntryHeader`: round, task, group and spot
  share one wrapping line (all stay on screen, C1). Previous/Next round stays
  where it is, under the entry header; only the gaps around it tighten. This
  one-line header and the tighter gaps apply at every width.
- **WI-3 — Save within reach.** `CaptureForm`: below `sm`, Save is full-width
  and sticks above the bottom tab bar (`--app-shell-footer-offset`, so a frame
  with no bar sticks to the screen's edge). A field that takes focus is
  scrolled clear of it, label and error message included, and a refusal is
  scrolled into view, since Save can now be pressed with the end of the form
  off screen.
- **WI-4 — tests and checks.** Vitest for WI-1 to WI-3; gates, e2e, and a
  375 px browser check of both routes. A real-phone keyboard check is the
  owner's.

**End-to-end:** none added. The behaviour is layout, which the engine has no
part in; `npm run e2e` runs because the journeys drive Save on both routes.

## Verification

- **Gates (2026-12-28):** `npm run lint`, `npm run format:check`,
  `npm run build` and `npm test` clean.
- **End-to-end:** `npm run e2e` 87 passed, 23 skipped.
- **Viewport check:** 375 x 812 in Playwright's phone project (touch
  emulation) against the e2e engine, F5J and F3K, both routes, as a
  competitor and as an organiser who competes; the Score route also at
  1280 x 800, where Save is not stuck and only WI-2's header and gaps differ.

  | F5J, 375 x 812 (y in px) | Save before | Save after | First field before | First field after |
  | --- | --- | --- | --- | --- |
  | Own entry, competitor | 997 | 694 | 460 | 337 |
  | Score, competitor | 937 | 694 | 400 | 281 |
  | Own entry, organiser | 1057 | 694 | 520 | 337 |
  | Score, organiser | 997 | 694 | 460 | 281 |

  Save is 343 x 44, ending 10 px above the tab bar. The competition header
  went from 113 px to 22 px. No field that takes focus sat under Save or the
  header, at 812 px or at 420 px (a stand-in for an open keyboard).
- **After `ui-reviewer` (2026-12-28):** every finding fixed, with tests for
  the focus, refusal and header behaviour and for the two CSS rules. Lint,
  format check, build and `npm test` (1054) clean; `npm run e2e` 87 passed,
  23 skipped.
- **Dummy route:** 375 x 812 shows the name alone on one line, truncated, and
  Save stuck above the tab bar; 1280 x 800 keeps the full header and a Save
  at the form's end. No sideways scroll at either.
- **Errors and Save:** at 375 px, 812 and 420 px high, the focused field's
  error sat above Save, after pressing Save and after Enter in the field.
- **Not checked:** a real phone with its keyboard open.
