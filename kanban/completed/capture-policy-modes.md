# Story — Capture-policy modes in the UI: competitors-only and own-entry-only

**Status:** Complete 2026-10-08 · **Raised:** 2026-10-08 · **Unblocked by:**
`kanban/completed/ss_capture-policy-modes.md` (engine `9d06252`,
`SoarScore2/kanban/completed/ss_capture-policy-modes.md`)

## What

Offer the two new engine modes in "Who can enter scores", gate the Score
area on them honestly, and reshape score navigation for own-entry:

- **Organise:** `CompetitorsOnly` ("Only competitors in this competition")
  and `OwnEntryOnly` ("Pilots enter only their own scores") radios; both
  save with empty `capturers`.
- **Gate:** competition cards and area tabs show Score optimistically under
  the new modes (summaries carry no competitor list — engine Decision 8);
  `ScoreGate` checks the full record (`competitors[].personRef`,
  withdrawn excluded) and refuses honestly; the engine still authorises
  every command.
- **Own-entry navigation:** pilot picking filters to self (organisers see
  everything); another pilot's page refuses with a link to the pilot's own;
  after saving, Next goes to the pilot's own next group in draw order.
- `explainCaptureFailure` learns `auth.capturePolicy.notOwnEntry`; `denied`
  copy goes mode-neutral.

## Why it matters

Without this the engine's modes are unreachable: organisers cannot choose
them, and scorers under them would face the old navigation (next pilot in
the round) they are no longer allowed to use.

## Before starting

- Engine truth: SoarScore2 `9d06252` — D10 steps 7–8, `denied` for
  non/withdrawn competitor, `notOwnEntry` (403) for entry mismatch, any
  role counts as own, `capturers` ignored for both modes, list data
  unchanged (optimistic cards).
- `src/api/schema.d.ts` regenerated from the local engine (`npm run
  api:generate` with `ENGINE_URL=http://localhost:5001`); it now reads
  `OrganisersOnly | AnyRegisteredPerson | CompetitorsOnly | OwnEntryOnly |
  AllowList`. Until the engine deploys, CI's `api:check` (against the
  deployed document) fails on this drift — expected, lifts on deploy.
- Person-id comparison stays case-insensitive (existing `canScore`
  precedent); withdrawn means `withdrawnAt != null`.
- The tree carries other stories' uncommitted work — touch only this
  story's files.

## Plan

- **WI-1 — Access rules.** `src/shell/access.ts`: `canScore` admits new
  modes optimistically at summary level (documented, Decision 8); new
  `competitorEntry` + `canScoreRecord` precise against the full record;
  `scoringRefusal` gains competitors-only copy. Tests in `access.test.ts`.
- **WI-2 — Organiser options.** `CapturePolicyPanel` two radios; setup page
  already sends `[]` for non-`AllowList`. Tests in `organise.test.tsx`.
- **WI-3 — Honest gate.** `ScoreGate`: old modes as today; new modes fetch
  the record and admit live competitors (organisers always). Withdrawn gets
  its own refusal. Tests in `navigation.test.tsx` (+ record mock).
- **WI-4 — Own-entry navigation.** `TaskRoundPage` filters to self;
  `PilotPage` refuses non-own with a link to own, and Next becomes own next
  group (`nextOwnTaskRound` in `capture.ts`, draw order via
  `drawnTaskRounds` + `groupOf`); `explainCaptureFailure` learns
  `notOwnEntry` and neutral `denied` copy. `fakeEngine` enforces both modes
  + entry binding. Tests in `score.test.tsx`.
- **WI-5 — Reconcile.** Tick the completed handover story; `npm test`,
  `lint`, `build`; note `api:check` waits on engine deploy.
