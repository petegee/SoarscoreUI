# Story — Remove the "any registered person" capture-policy option

**Status:** Complete, built 2026-12-10 · **Raised:** 2026-12-07 (SoarScore2 baseline security review; the engine is dropping the `AnyRegisteredPerson` capture-policy mode) · **Started:** 2026-12-10

## What

SoarScore2 is removing the `AnyRegisteredPerson` capture-policy mode
(story `remove-any-registered-person-capture-mode.md` in the SoarScore2
repo). The UI stops offering and recognising it. Remaining modes:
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

## Plan

**End-to-end:** none, because the change is panel rendering and the access
gate, both fully covered by Vitest; it adds no engine-computed value, policy
refusal, cross-person behaviour or new wire shape. The e2e journeys drive this
screen anyway (organiser-day), so `npm run e2e` ran on this branch on
2026-12-10: 18 passed.

- **WI-1 — Panel.** Remove the option, label and description from both the
  editable `Radio.Group` and the frozen (`draw accepted`) one. A stored mode of
  `AnyRegisteredPerson` then matches no radio: show a yellow `Alert`
  (`role="alert"`, "Saved setting no longer offered") rather than silently
  rewriting it, and send no command unless they change a setting (law 5).
- **WI-2 — Access.** In `src/shell/access.ts`, drop the early returns in
  `canScore` and `canScoreRecord`, drop the mode from `canScoreOthers`, and
  update the comment at ~line 124 that lists who may score another pilot.
- **WI-3 — Fake engine.** Drop the branch from `admitted` in
  `src/test/fakeEngine.ts`, as the engine now does.
- **WI-4 — Tests.** In `access.test.ts`, `navigation.test.tsx`,
  `organise.test.tsx`, `prepare.test.tsx`, `entryRulings.test.tsx`,
  `classParameters.test.tsx` and `score.test.tsx`, swap the mode for
  `CompetitorsOnly` or `AllowList` where an open capture list is needed. Add
  panel tests for a stored `AnyRegisteredPerson` (no option offered, the alert
  shown, nothing sent until a new mode is chosen) and gate tests: the stored
  mode refuses everyone but an organiser in `canScore`, `canScoreRecord` and
  `canScoreOthers`.
- **WI-5 — Docs (owner approval).** Done: `docs/architecture.md` updated, and
  LADR-0001 amended 2026-12-10 with the owner's approval, with a note naming
  the engine's security review and this story.
- **WI-6 — Verify and reconcile.** `npm run lint`, `format:check`, `build`,
  `test` (961) green. Viewport: a temporary Playwright run over the local
  e2e stack drove Prepare · Details & settings at both persona widths
  (375 px phone, 1280 px desktop), plain and with a competition stored with
  the removed mode (stored via the engine API, since the UI no longer offers
  it): no sideways page scroll in any state, the flagged alert and disabled
  Save rendering as designed; the spec was deleted afterwards. Run
  `ui-reviewer` over the diff — done, findings closed in `ef5660d` (gate
  tests, `role="alert"`, e2e pass recorded); nits taken. Reconcile
  `tech-debt.md` and `deferred-decisions.md` at completion.

**Verification (as run):** lint, format:check, build, `npm test` 961 passed;
`npm run e2e` 18 passed (2026-12-10); viewport check as in WI-6; ui-review
over `main...HEAD` clean of blockers and should-fixes.

**Schema note:** `src/api/schema.d.ts` still lists the mode because it is
generated from the deployed engine and must not be hand-edited. The UI stops
using it; `npm run api:generate` picks up the removal when the engine ships it.
No `api:check` change is expected now.
