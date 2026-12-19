# Story — E2E journey: capture policies and structural refusals (Score)

**Status:** Complete, built 2026-12-19 · **Raised:** 2026-12-18 (Playwright coverage review)

## What

A journey that checks what the engine allows and refuses, and that the UI
offers capture exactly when the engine would take it:

- **Capture policies.** Under "own entry only", Tama can record her own
  entry but not Pete's. Under "competitors only", FieldRig (no role) is
  refused. Under "organisers only", Tama is refused. Organisers always pass.
- **Structural refusals (law 6).** A withdrawn competitor can't be
  captured. A task-round that is closed can't be captured until it is
  reopened.
- **No gating on order.** Round 2 can be captured before round 1.
- For each, both sides: the control is offered or disabled as the engine
  would decide, and a call the engine refuses shows the refusal text for
  its `ApiError.code`.

## Why it matters

Serves C1, S1, O4 and D4. Policy refusals are one of the kanban skill's
named reasons for an e2e test: the engine's policy table decides them, and
`src/shell/access.ts` only mirrors it. Today one policy is set and one
person kept out; a drift between the mirror and the engine would hide or
offer capture wrongly on the field.

## Before starting

- **After** `e2e-foundations.md` (the fixture sets the policy, and its
  `expectRefusal` helper declares the expected 4xx).
- **Read** `SoarScore2/src/Soarscore.Application/Auth/CommandPolicyTable.cs`
  for which code each refusal carries.
- **Check** whether the allow-list policy needs a persona beyond the four in
  `e2e/appsettings.E2E.json`.
- **End-to-end:** new spec `e2e/capture-refusals.spec.ts`.

## Plan

**End-to-end:** new spec `e2e/capture-refusals.spec.ts` (phone and desktop
projects), each test on its own `drawnCompetition` (F5J).

**Engine rules read (SoarScore2 `CapturePolicyPolicy.cs` and `.Auth.cs`,
read-only).** Organisers always pass. Otherwise: no policy or
`OrganisersOnly` is `auth.capturePolicy.denied`; `AllowList` admits only a
listed person (`auth.capturePolicy.denied` otherwise); `CompetitorsOnly` and
`OwnEntryOnly` need a live (not withdrawn) competitor entry, else
`auth.capturePolicy.denied`; `OwnEntryOnly` adds
`auth.capturePolicy.notOwnEntry` for anyone else's entry. Structural
refusals come from the command itself (`openEntry.competitorWithdrawn`,
`openEntry.taskRoundClosed`), not the policy.

**Allow-list persona.** No new persona is needed: the allow-list names a
person id, and Tama (listed) and FieldRig (not) are both already there.

- **WI-1 Policies.** One test per policy that matters, each checking what
  the UI offers and the engine's code:
  organisers only (Tama has no Score area; her `open-entry` is refused
  `auth.capturePolicy.denied`; Pete passes); competitors only (FieldRig is
  refused, Tama may record Pete); own entry only (Tama's own entry is
  offered, Pete's isn't and the UI says why; the engine refuses her
  `open-entry` for Pete with `auth.capturePolicy.notOwnEntry`; Pete passes);
  allow-list (listed Tama may record, unlisted FieldRig is refused).
- **WI-2 Structural refusals.** A withdrawn pilot: the list marks them
  withdrawn and the page offers no form, and the engine refuses
  `openEntry.competitorWithdrawn`. A completed task-round: the page says new
  pilots can't be entered and offers no form, the engine refuses
  `openEntry.taskRoundClosed`, and after the organiser reopens it through
  the screen the form is offered and the capture is accepted.
- **WI-3 No gating on order (law 6).** Round 2 is recorded before round 1 is
  touched, and the standings follow the engine's computation.
- **WI-4 Stale screen.** A form the policy changed under: the UI shows the
  text for the engine's code when the refusal comes back through the screen.
- **WI-5 Gates.** lint, format:check, build, test, `npm run e2e` (twice),
  `ui-reviewer`, board reconciliation.

## As built

- **WI-1 Policies.** Four tests: organisers only (Tama kept out, with the
  screen's reason; the organiser records), competitors only (FieldRig refused
  `auth.capturePolicy.denied`, Tama records Pete), own entry only (Pete's
  entry refused `auth.capturePolicy.notOwnEntry` and not offered, Tama's own
  recorded, the organiser still offered Tama's), allow-list (the engine's
  allow-list is set through the engine in the test; Tama listed records,
  FieldRig refused). No persona was added: the allow-list names Tama's
  person id.
- **WI-2 Structural refusals.** A withdrawn pilot (`openEntry.competitorWithdrawn`,
  row marked Withdrawn, no form; a withdrawn scorer is refused
  `auth.capturePolicy.denied` and told so) and a completed task-round
  (`openEntry.taskRoundClosed`, no form, organiser reopens through Run the
  day, then capture is offered and accepted).
- **WI-3 Order.** Round 2 recorded before round 1; round 1 still offered, and
  recorded afterwards.
- **WI-4 Stale screen.** A form open while the organiser changes the policy:
  Save shows "You're not admitted to enter scores..." (declared with
  `expectRefusal('auth.capturePolicy.denied')`).
- **Side fixes.** `e2e/competition-day.spec.ts` assumed its competition's card
  was on the first page of "My competitions" (the list pages at ten), which the
  extra competitions today broke; it now clicks the card only when it is
  there and goes on to the competition either way. A known axe contrast
  violation on the withdrawn pilot's disabled row is skipped in `KNOWN_AXE`.
  Both are in `tech-debt.md`.

## Verification

- **Gates:** `npm run lint`, `format:check`, `build` and `npm test` (985
  tests) pass. `npm run e2e` passed in two full runs in a row (36 tests:
  the new spec's 16 on phone and desktop included).
- **Review:** `ui-reviewer`: no law breaks. Fixed: round 1's "not recorded"
  now asserted, the organiser's offer on Tama's entry is checked on screen,
  and the form filling is shared. The Mantine class hash in the new
  `KNOWN_AXE` pattern and the unreached texts are in `tech-debt.md`.
- No viewport check: no screen changed.
