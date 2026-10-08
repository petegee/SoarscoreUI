# SS Story — New capture-policy modes: competitors-only and own-score-only

**Status:** Complete 2026-10-08: engine shipped (`9d06252`,
`SoarScore2/kanban/completed/ss_capture-policy-modes.md`), UI regenerated and
implemented (`kanban/completed/capture-policy-modes.md`) · **Raised:**
2026-10-07 · **Engine observed at:** `master` @ `9cab0e1`

## What

Extend "Who can enter scores" with two organiser options:

1. **Only competitors in this competition** ("only those registered for this comp").
   Anyone entered as a competitor in this competition may enter scores
   (for anyone, as today under `AnyRegisteredPerson`). Withdrawn competitors
   are excluded. Organisers always pass, whatever the policy says.
2. **Own score only** ("can only enter their own score"). A competitor may
   open, capture and amend **only** entries where the competitor is
   themselves. Non-competitors are denied entirely. Organisers are unaffected.

Owner decisions (2026-10-07): entered-competitors-only excluding withdrawn;
own-mode covers open/capture/amend; self-only score screens filter to self
and "Next" after saving goes to the pilot's own next group (own entry in the
next task-round in draw order containing them).

## Why it matters

Clubs want tighter control than "anyone registered" without maintaining an
allow-list by hand: a competitors-only day where pilots score each other, and
a strict self-entry day where each pilot enters only their own card. The
second changes score navigation, not just permission.

## Verified facts

Engine (`9cab0e1`, read-only):

- `src/Soarscore.Domain/Competitions/CapturePolicy.cs:14`:
  `enum CapturePolicyMode { OrganisersOnly, AnyRegisteredPerson, AllowList }` —
  the two new modes do not exist.
- `src/Soarscore.Application/Auth/Policies/CapturePolicyPolicy.cs` evaluates
  D10 in order: organiser pass → null/`OrganisersOnly` deny → unlinked deny →
  `AnyRegisteredPerson` allow → allow-list check. No competitor or entry
  reads.
- `src/Soarscore.Domain/Competitions/Competition.cs:ConfigureCapturePolicy`
  defects an empty `AllowList` and ignores `capturers` for non-`AllowList`
  modes — new modes need the same treatment (empty capturers).
- `src/Soarscore.Application/Auth/CommandPolicyTable.cs:83-86` maps
  `OpenEntry` (competition-scoped) and `OpenFlight`/`CaptureMeasurement`/
  `AmendMeasurement` (entry-scoped, competition resolved via `IEntryQuery`)
  to the capture policy. Rulings stay `OrganiserPolicy`.

UI (this repo):

- `src/api/schema.d.ts:5973`: `CapturePolicyMode` is the 3-value union,
  generated from the engine's OpenAPI. Never hand-edit (CLAUDE.md); new
  values arrive via `npm run api:generate` after the engine ships.
- `src/organise/CapturePolicyPanel.tsx:51-57` renders the three radios;
  `src/organise/CompetitionSetupPage.tsx:104,130,217-220` defaults,
  dirties and saves the policy with `capturers` only for `AllowList`.
- `src/shell/access.ts:29-37` (`canScore`) mirrors D10 step-for-step against
  `CompetitionSummary`, which carries `capturePolicy` and `organiserRef`
  but **no competitor list** (`src/api/schema.d.ts:6076-6077`) — so cards
  from `GET /competitions` cannot decide the new modes without more data.
  The full record (`GET /competition`) has `competitors[].personRef`; the
  roster (`GET /competition-roster`) has `competitorRef` + name but no
  person ids, so neither substitutes alone.
- `src/score/status.ts:56-66` (`nextNotRecorded`) drives today's "Next pilot
  not recorded" within the same task-round (`src/score/PilotPage.tsx:199-223`).
  Self-only "next" (own next group) needs draw order + own competitor, and
  possibly other rounds' recordings — a UI-story design point.

## Blocking note

No UI code for the new modes can land before the engine ships them: sending
an unknown `mode` to `/configure-capture-policy` fails against the real
engine, and gating without engine enforcement would be show-only (the
engine authorises every call). Parks:

- organiser options UI (`CapturePolicyPanel`, `CompetitionSetupPage`);
- `canScore`/`scoringRefusal`/`areasFor` and `ScoreGate`;
- self-only score navigation (filter to self, next-own-group);
- `fakeEngine` + tests (`access`, `organise`, `navigation`, `score`).

## Hand-over to SoarScore2

Standalone section for an agent working in SoarScore2. Paths below are
relative to the SoarScore2 repo root.

### What

Add two `CapturePolicyMode` values: competitors of this competition only,
and own-entry only. Organiser pass (D10 step 2) and the null-policy safe
default are unchanged.

### Verified facts (observed at `9cab0e1`, re-verify before acting)

- Enum: `src/Soarscore.Domain/Competitions/CapturePolicy.cs:14`.
- Evaluation: `src/Soarscore.Application/Auth/Policies/CapturePolicyPolicy.cs`
  (D10 steps 1–6, first match wins; entry-scoped commands resolve the
  competition through `IEntryQuery`).
- Validation: `src/Soarscore.Domain/Competitions/Competition.cs`
  (`ConfigureCapturePolicy` — empty-`AllowList` defect, `capturersIgnored`
  defect for other modes).
- Command mapping: `src/Soarscore.Application/Auth/CommandPolicyTable.cs:46,83-86`.
- Policy read port: `ICompetitionsQuery.FindCapturePolicyAsync`
  (`src/Soarscore.Application/Queries/Competitions/ICompetitionsQuery.cs:27`).

### Why it matters to the UI

The UI mirrors this policy in `src/shell/access.ts` to decide what to show,
and the engine's refusal stays final. Without engine enforcement the UI
cannot offer these options honestly. The UI also needs to know *who* is a
competitor from list data (see design questions).

### Proposed shape (SoarScore2 to settle)

- Names (suggestions only): `CompetitorsOnly` and `OwnEntryOnly`.
- `CompetitorsOnly`: allow iff `user.PersonId` is a non-withdrawn competitor
  of the competition. Needs a competitor read in the policy (personId set
  for the competition, with withdrawal state) — competition configuration,
  so NFR-4 order-invariance holds; confirm withdrawal flipping auth is
  acceptable, or admit withdrawn at policy level and leave the exclusion to
  the UI.
- `OwnEntryOnly`: `CompetitorsOnly` plus entry binding —
  - `OpenEntry` (competition-scoped): the body's `competitorRef` must be the
    caller's own competitor;
  - entry-scoped (`OpenFlight`, `CaptureMeasurement`, `AmendMeasurement`):
    the entry's competitor must be the caller's own competitor.
  - Entry `competitorRef` is immutable after opening, so reading the entry
  row stays order-invariant (NFR-4), but flag it: if the policy must keep
  its "configuration + principal only" shape, enforce the entry binding in
  the handlers instead and say so.
- `capturers` stays empty/ignored for both modes (extend the
  `capturersIgnored` validation).
- OpenAPI regenerates the new enum values; the UI picks them up via
  `openapi-typescript`.

### Design questions

- Exact enum names and refusal codes/messages (`auth.capturePolicy.denied`
  with a mode-specific message, or distinct codes per mode?).
- Withdrawn competitors: denied at policy level, or admitted with the UI
  filtering them out?
- Own-mode + reflight/second entries (`Entitled`/`Filler`, annulled entries):
  strictly the caller's `Original` entry, or any entry of the caller?
- Competition list data: `CompetitionSummary` carries no competitor list,
  so the UI's competition cards cannot gate Score for the new modes. Options:
  (a) include competitor person ids (or an `isCompetitor`-style flag per
  caller — caller-specific summaries are a bigger change); (b) leave
  summaries as-is and let the UI show Score optimistically with the area
  gate refusing; (c) UI fetches full records per competition. Which is
  acceptable? Note the roster read has no person ids and cannot substitute.
- Should `GET /competition-roster` gain person refs, or is that a PII line
  not to cross (it currently carries no contact details by design)?

### Acceptance

- [ ] `CapturePolicyMode` has the two new values with domain validation
  (empty capturers; non-`AllowList` capturers ignored/defected as today).
- [ ] D10 evaluation: organiser always passes; unlinked denied; new modes
  deny as specified, with stable refusal codes the UI can branch on.
- [ ] Entry binding for own-mode enforced on `OpenEntry` and all three
  entry-scoped capture commands (policy or handler — recorded where it
  landed and the NFR-4 stance stated).
- [ ] Decision on withdrawn competitors recorded.
- [ ] Decision on competition-list data for UI gating recorded.
- [ ] OpenAPI exposes the new values; UI regenerates cleanly.

## SoarscoreUI's part as it lands

Shipped 2026-10-08 in `kanban/completed/capture-policy-modes.md`:

- `npm run api:generate` (against a local engine at `9d06252`, since the
  deployed document still shows three modes): `CapturePolicyMode` now reads
  `OrganisersOnly | AnyRegisteredPerson | CompetitorsOnly | OwnEntryOnly |
  AllowList` (`src/api/schema.d.ts:5973`).
- `src/shell/access.ts`: `canScore` admits the competitor modes
  optimistically at summary level (Decision 8); new `competitorEntry`,
  `isLiveCompetitor` and `canScoreRecord` check the full record;
  `scoringRefusal` + `withdrawnRefusal` copy.
- `CapturePolicyPanel` + `CompetitionSetupPage`: two new radios, saved with
  empty `capturers` (the setup page already sent `[]` for non-`AllowList`).
- `ScoreGate`: old modes as before; competitor modes check the record and
  refuse withdrawn distinctly.
- Own-entry navigation: `TaskRoundPage` filters to self, `PilotPage` refuses
  non-own with an "Enter your own score" link, Next becomes `Your next
  group` (`nextOwnTaskRound` in `capture.ts`); `explainCaptureFailure`
  learns `notOwnEntry` with mode-neutral `denied` copy; `fakeEngine`
  enforces both modes + entry binding.
- Verified: `npm test` 201/201, `tsc -b` clean, `eslint` clean.
- Known: CI's `api:check` regenerates from the *deployed* document, so it
  fails on this drift until the engine deploys — expected, lifts on deploy.
  Do not run it until then (it would revert `schema.d.ts`).

## Acceptance (this story)

- [x] Engine ships both modes with the acceptance above; commit recorded here.
- [x] `npm run api:generate` shows the new `CapturePolicyMode` values.
