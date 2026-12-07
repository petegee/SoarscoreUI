# Story — Remove the "any registered person" capture-policy option

**Status:** Backlog · **Raised:** 2026-12-07 (SoarScore2 baseline security review; the engine is dropping the `AnyRegisteredPerson` capture-policy mode)

## What

SoarScore2 is removing the `AnyRegisteredPerson` capture-policy mode
(`kanban/backlog/remove-any-registered-person-capture-mode.md` in the
SoarScore2 repo). The UI stops offering and recognising it. Remaining modes:
`OrganisersOnly`, `CompetitorsOnly`, `OwnEntryOnly`, `AllowList`.

- `src/organise/CapturePolicyPanel.tsx` (two places, around lines 61 and 101):
  drop the option, its label and its explanation text.
- `src/shell/access.ts` (around lines 43, 77, 124 and 135): drop the
  `AnyRegisteredPerson` branches and update the comment that lists the modes.
- `src/test/fakeEngine.ts` (around line 809): drop the branch, so the fake
  matches the engine.
- Tests that name the mode (`access.test.ts`, `navigation.test.tsx`,
  `organise.test.tsx`, `prepare.test.tsx`, `entryRulings.test.tsx`,
  `classParameters.test.tsx`, `score.test.tsx`): use `CompetitorsOnly` or
  `AllowList` where they need an open capture list.
- Docs that list the modes: `docs/architecture.md` (around line 117) and
  `docs/ladr/ladr-0001-ui-architecture.md` (around line 27). The LADR is a
  decision record, so amend it only with the owner's approval.

## Why it matters

With open sign-up, this mode let any Google account holder capture and amend
scores in a competition. An organiser who wants scorers on their own phones
still has `CompetitorsOnly` (anyone entered in that competition) and
`AllowList` (named people); the UI should steer them there instead of offering
an option the engine refuses.

## Before starting

- **Order:** land with, or just after, the SoarScore2 story. Until the engine
  drops the mode it still accepts it; after, it refuses it, so a UI that still
  offers it would show a failing option.
- **Re-verify (rule 8):** the file and line references above were read on
  2026-12-07 and will drift.
- **Existing competitions:** green-field, none are live, so no migration. Check
  how the panel renders a competition whose stored mode is no longer in the
  list, in case a test fixture still holds one.
