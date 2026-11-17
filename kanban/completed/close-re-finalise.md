# Story — Re-finalise after a tie-break outcome (Close)

**Status:** Complete, built 2026-11-17 · **Raised:** 2026-11-11 (split from
`director-shell-run-the-day.md`)

## What

Let the Contest Director declare the final results again after a new tie-break
outcome, so D7's "reopen and re-finalise if I must" is met. The engine takes a
second competition-scope finalisation only when a tie-break outcome has been
recorded since the last one, so the UI can offer it exactly then.

## Why it matters

Serves **D7** (Contest Director). Today Results hides Finalise once the
competition is finalised, and `director-shell-run-the-day.md` moves that control
unchanged to Close. After a late tie-break outcome the engine would accept a new
declaration, but the UI offers no way to make it.

## Before starting

- **Depends on** `director-shell-run-the-day.md` (the Close section).
- **Law 3.** Offer the control; the engine decides. No client arithmetic:
  comparing the latest finalisation's `at` with the newest tie-break outcome's
  `at` is not score arithmetic.
- **Engine facts.** `Finalise` refuses a second declaration
  (`finalise.alreadyFinalised`) unless `TieBreakOutcomes` holds an outcome newer
  than the last competition-scope finalisation
  (`SoarScore2/src/Soarscore.Domain/Competitions/Competition.cs:2743-2757`,
  read 2026-11-11).
- **End-to-end:** extends `e2e/organiser-day.spec.ts`, because the control's
  visibility depends on engine state the fake can only imitate: the engine
  accepts a second declaration only after a tie-break outcome newer than the
  last finalisation. So the journey finalises first, then records a late
  tie-break outcome through the engine's own command, then sees the re-finalise
  control appear and a second declaration accepted. (The split note above said
  "record, finalise, then see it" — that order is wrong: an outcome recorded
  before the declaration is older, not newer, and correctly offers nothing.)
  Vitest covers the button's own logic; the real engine settles whether it
  shows.

## Plan

The engine's rule is read-only fact (`Competition.cs:2743-2758`, read
2026-11-17): a second competition-scope Finalise is accepted only when some
`TieBreakOutcome.At` is strictly later than the last competition-scope
`Finalisation.At`. Both timestamps are on `GET /competition`
(`schema.d.ts:7438,7441,7826,8602`), so the Close page can offer Re-finalise
exactly then. Comparing timestamps is not score arithmetic (law 3). The engine
still decides the declaration; the UI's `finalise.alreadyFinalised` wording
must say why a refused attempt was refused.

- **WI-1 — Eligibility helper.** Beside `latestFinalisation` in
  `src/common/standings.ts`, add a pure `canReFinalise(competition)` matching
  the engine's rule (competition-scope finalisation; any tie-break outcome
  strictly newer). Unit-test no finalisation, no outcome, an older outcome, a
  newer outcome, phase-scope finalisations, and several outcomes —
  `<story>.md WI-1`.
  **Done 2026-11-17:** `canReFinalise` in `src/common/standings.ts`, eight tests
  in `src/common/standings.test.ts`. `latestFinalisation` now picks MaxBy `at`,
  as the engine does, rather than the last array entry.
- **WI-2 — Fake engine.** It stores outcomes without `at` and never emits them
  on `/competition`, and refuses any second finalise
  (`src/test/fakeEngine.ts:2156`). Give recorded outcomes a server-stamped
  `at`, emit `tieBreakOutcomes` on the read, and apply the engine's newer-outcome
  rule to the second declaration (with a new revision). Test the accept and
  refusal paths — `<story>.md WI-2`.
  **Done 2026-11-17:** outcomes carry a stamped `at`, are emitted on
  `/competition`, and the second declaration follows the engine's strict-`>`
  rule with revision 2; two tests in `src/test/fakeEngine.test.ts`.
- **WI-3 — Close UI.** Show `FinaliseCompetition` in a re-finalise mode when the
  competition is finalised and `canReFinalise` holds: "Re-finalise…",
  "Re-finalise this competition?", "Yes, re-finalise", and text naming the new
  tie-break outcome as the reason. Keep hiding it when nothing new has been
  recorded. Screens stay organisers-only; one command, no arithmetic —
  `<story>.md WI-3`.
  **Done 2026-11-17:** `ClosePage.tsx` shows `FinaliseCompetition` in its new
  re-finalise mode only when `canReFinalise` holds; four tests in
  `src/organise/close.test.tsx`, including the refused path and the call body.
- **WI-4 — Refusal wording.** Reword `finalise.alreadyFinalised` in
  `src/common/explainCommand.ts` so a refused re-finalise says there is no new
  tie-break outcome to declare since the last finalisation; unit-test it —
  `<story>.md WI-4`.
  **Done 2026-11-17:** reworded in `explainCommand.ts`, with a unit test and a
  Close-screen test of the refusal.
- **WI-5 — End-to-end.** Extend `e2e/organiser-day.spec.ts` with a journey
  against the real engine: a drawn phase in the RES class (its phase 0 states
  `undefinedRequiresRuling`; the F5J class in the existing journey states no
  resolution directive), Finalise, then a tie-break outcome recorded after the
  declaration through the engine's own command. Reload Close, see the
  re-finalise control, and assert a second declaration is accepted —
  `<story>.md WI-5`. The engine records an inert outcome with no pending tie
  (`Competition.cs:3135-3141`), so no dead heat need be flown.
  **Done 2026-11-17:** a second journey in `e2e/organiser-day.spec.ts` sets up
  RES, binds its four setup values, scores one flight, declares, records a late
  outcome through the engine's own command, and sees the second declaration
  accepted. It asserts no sideways scroll at both viewports.
- **WI-6 — Close out.** Lint, format, build, test and e2e green; 375 px and
  1280 px checks of Close; `ui-review` over the diff; board reconciliation —
  `<story>.md WI-6`. **Done 2026-11-17**, recorded below.

## Review

`ui-review` run 2026-11-17 over the whole diff. Five findings, all fixed rather
than deferred, so nothing new went to `tech-debt.md`:

- **P2** the e2e cast the `/competition` read to a hand-written shape — now
  uses the generated `QueryResult<'/competition'>` type;
- **P2** the re-finalise test did not pin the command body — it now asserts the
  single `/finalise-competition` call's `competitionRef` and `by`;
- **P3** the "latest finalisation" was taken by array order, while the engine
  takes `MaxBy(At)` — `latestFinalisation` and the fake now select by `at`;
- **P3** the e2e's timed probe for "Complete all rounds" could skip the button
  — it now waits for the button itself;
- **P3** the refusal wording trailed off at "since" — now "since the last
  finalisation".

The rest held: law 3 (the timestamp compare is not score arithmetic), law 5
(one command), law 7 (the success re-read makes the control disappear), the
fake's fidelity, the new labels and alerts, and the coherent End-to-end line.

## Verification

- **Gates (2026-11-17):** `npm run lint`, `npm run format:check`,
  `npm run build` (260.9 kB gzipped first load, budget 285 kB) and `npm test`
  (947/947) green; `npm run e2e` 18/18 on both the phone (375 px) and desktop
  (~1280 px) projects. `api:check` not run: `src/api/schema.d.ts` is unchanged.
- **Viewports:** the new e2e journey asserts no sideways scroll on Close at
  375 px and ~1280 px, both while provisional and after re-finalisation.
- **Inventories:** this story discharged no standing debt and made no new
  "not now" decision, so `tech-debt.md` and `deferred-decisions.md` are
  unchanged.

The existing `e2e/organiser-day.spec.ts` note that tie-break outcomes are left
to Vitest no longer holds once WI-5 lands; replace it.
