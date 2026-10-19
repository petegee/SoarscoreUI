# Story — Team protection link (Organise)

**Status:** Backlog · **Raised:** 2026-10-19 (new scope found during `scoring-teams.md` build; never added there silently)

## What

On the scoring-team define form, an optional checkbox — **"Keep teammates apart in the draw"** — that, when ticked, does all of this from one UI action:

1. Defines the scoring team (`/define-scoring-team`) as today;
2. Defines a protection group (`/define-protection-group`) with a derived name;
3. Adds every team member to that protection group (`/add-protection-group-member` per member).

The protection group is otherwise an ordinary protection group: same rules, same freeze on the draw, same diagnostics. Unticked, nothing changes — today's behaviour stands.

Nothing here needs the engine; it's pure orchestration of the three commands that already exist.

## Why it matters

Club and national events routinely want clubmates both on one scoring team *and* kept apart in the draw. Today the organiser enters them twice: once as a team, once as a protection group. One tick should do both.

## Before starting

- **Depends on** `scoring-teams.md` (the define form, picker, team state) and `protection-groups.md` (the add-member flow, freeze behaviour). Do not start until both are in `completed/`.
- Engine facts (verified read-only against SoarScore2; no engine change needed):
  - `/define-scoring-team` mints a `ScoringTeamId`; `/define-protection-group` mints a `ProtectionGroupId`.
  - Protection membership freezes while any live phase exists (`addProtectionMember.drawExists`); scoring teams do not.
  - Names are unique within a kind only — a protection group and a scoring team may share a name, but two protection groups may not (`defineProtectionGroup.nameTaken`).
  - All three commands are Organiser-only (`CommandPolicyTable.cs`).
- Open questions to settle with the owner before growing the plan:
  1. **Freeze semantics:** protection freezes on any live phase, teams never freeze. Should the checkbox disable once a draw exists, with the refusal reason shown? Or should the flow refuse part-way? (Recommendation: disable the whole checkbox once a phase exists — half-sync state is worse than no sync.)
  2. **Derived name:** protect the team name suffix (e.g. `"Kahu (team)"`) or use the team name verbatim with a collision fallback? What happens on rename of the team (rename is unmodelled — the link breaks silently)?
  3. **Membership sync is one-shot:** adding/removing members *after* define does not sync. Is that acceptable for v1, or should the link be ongoing (which needs engine support — hand-over)?

## Plan (to be grown in place once the above are settled)

- **WI-1, the checkbox** on `ScoringTeamsPanel`'s new-team form, gated off while a live phase exists (WI-3).
- **WI-2, the orchestration** in `queries.ts`: a `useDefineScoringTeamWithProtection` mutation that sends the three commands in sequence on success, invalidating `keys.competition(competitionId)` afterwards (law 7). Keep team define and protection orchestration as separate labelled steps (law 5).
- **WI-3, the freeze:** checkbox disabled with the draw-exists reason once `livePhase() !== undefined`; protects against the add commands failing part-way.
- **WI-4, refusals in plain words:** `defineProtectionGroup.nameTaken` → wording that a protection group with that name already exists; `addProtectionMember.drawExists` → freeze wording pointing at the Draw page.
- **WI-5, tests** against the fake engine: define-with-protection sends all three bodies in order; blank team name still explained; freeze disables the checkbox; cross-kind name coincidence (team "Kahu" + protection "Kahu") allowed.
- **WI-6, verify and ship:** browser at 375 px as Pete against a local engine; tick the box, confirm the protection group appears in the Draw review's "Kept apart" section; draw and verify members stay apart; unticked runs today's behaviour. `npm test`, lint, build, api:check.

## Out of scope

- Ongoing sync: later edits to the team do not update the protection group (the link is define-time only). If wanted, that needs engine support — a hand-over, not a UI workaround.
- Editing an existing team to add protection after define (the freeze makes this phase-dependent anyway).
- Protection groups without teams — those already exist in `protection-groups.md`.
