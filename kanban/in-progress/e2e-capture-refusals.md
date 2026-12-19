# Story — E2E journey: capture policies and structural refusals (Score)

**Status:** In progress · **Raised:** 2026-12-18 (Playwright coverage review)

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
