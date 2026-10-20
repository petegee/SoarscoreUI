# SS Story — Protect a scoring team in the draw

**Status:** Completed 2026-10-20 — SoarScore2 shipped
`POST /protect-scoring-team` on 2026-10-20; the as-built shape and every
divergence from this story's assumptions are in §What the engine shipped
(SoarScore2, 2026-10-20) below. **The UI's own work landed in
`kanban/completed/team-protection-link.md`.** `api:check` against the deployed
engine now serves the same document as the UI's schema; `api:check` will pass
once that schema change is committed.
· **Raised:** 2026-10-20, out of `kanban/blocked/team-protection-link.md`
· **Decisions settled with the owner:** 2026-10-20 (worked examples below) ·
**Engine observed:** read-only against the local SoarScore2 tree. No commit
hash: law 1 (CLAUDE.md) forbids git commands in that repo, so every engine
fact cites `path:line` instead. · **UI at:** `7893364`, UI work started at
`55059ac`

## What

One engine command that keeps an existing scoring team's members apart in the
generated draw:

```
POST /protect-scoring-team
{ "competitionRef": { "value": "<competition id>" },
  "teamRef":        { "value": "<scoring team id>" } }
→ 200 ProtectionGroupId            (or { value, warnings } when it skipped anyone)
```

It ensures the team has a protection group holding the team's **current live
members**: creating the group if needed, adding members missing from it, and
recording that the group belongs to the team. Idempotent top-up — pressing it
again is safe and self-healing, never destructive. One command, one append,
atomic: either the team is protected or nothing changed.

Today the UI cannot do this. `DefineProtectionGroup` takes a name and nothing
else, and `AddProtectionGroupMember` takes one competitor per command, so a UI
that "protects a team" would have to fan out over N+1 commands with no
atomicity, no single refusal, and no link it can trust.

## Why it matters

Club and national events routinely want clubmates both on one scoring team
*and* kept apart in the draw. Today the organiser enters them twice: once as a
team, once as a protection group. `kanban/blocked/team-protection-link.md`
asked for one tick on the **define-team** form to do both — but a team is born
with no members (`DefineScoringTeam` is name-only; members arrive later, one
per `/assign-scoring-team-membership`), so at define time there is nobody to
protect. The link has to be made **after** the team exists, and that is a
cross-aggregate act (read the team's memberships, write a protection group)
that belongs in the engine, not in a client-side batch.

This is also the one place the UI needs a genuine composite. UI law 5 allows
one user action to issue one intent command; the only composite the UI has
today is recording a flight (`open-entry` → `open-flight` →
`capture-measurement`). "Protect this team" is the same shape of gesture, with
more members — a compound write the engine should own.

## Settled decisions (worked examples)

Cast used throughout: 2026 North Island F5J, 12 pilots entered. Pete
organises. Team **"Kahu"** = Tama (#1), Rangi (#2), Moana (#3). Hine (#4)
turns up on Saturday.

### D1. Idempotent top-up, never destructive

*Friday:* Pete protects Kahu → a group holding Tama, Rangi, Moana.
*Saturday:* Hine is entered and added to the team. Pete presses again → the
engine adds only Hine and the UI can say "Now all 4 are kept apart".

- Rejected — **one-shot + refuse**: the second press says "already kept apart",
  leaving Hine protected only if Pete notices a "Not kept apart" badge and
  fixes her one existing command at a time. With five latecomers that is five
  presses, and an unnoticed badge means the draw quietly co-groups clubmates.
- Rejected — **mirror the team (remove as well as add)**: on press the group
  would also drop anyone no longer on the team. Auto-doing that on a team edit
  would make `clear-scoring-team-membership` write protection membership — a
  draw gate by the back door, against `teams-mvp.md:78-83` decision 6.
- Consequence accepted: a member removed from the team **stays** in the group
  (inert if withdrawn, harmless if not), and the UI shows the reverse drift
  (D6). A press with nothing missing succeeds as a no-op.

### D2. The team↔group link is stored, not inferred from the name

The engine records which team a group was made for (proposed: an optional
`ScoringTeamRef` on `ProtectionGroup`), and `GET /competition` exposes it.

- Rejected — **name convention only**: Pete once manually created a protection
  group called "Kahu (team)" (he copied the convention) holding two pilots from
  another club. Under a name join the team block would report Kahu as protected
  when no such link exists, and those two strangers would sit inside what he
  thinks of as the team's protection. A join on a human-typed name cannot tell
  the two apart, and any future rename would break it silently.

### D3. The group's name is a derived label: suffixed, auto-uniquified

`"Kahu (team)"`; if that is taken, `"Kahu (team) 2"`. The name is cosmetic —
D2 makes the link the join, so the name only has to be readable in the
protection panel.

- Rejected — **verbatim "Kahu" + refuse on collision**: Pete already has a
  manual protection group named "Kahu". Because **neither rename nor delete
  exists** for a protection group, refusing is a dead end he cannot clear.
- Rejected — **verbatim "Kahu" + adopt on collision**: the team's three join
  his existing group of two, so all five become pairwise kept apart — 10
  protected pairs where he asked for 3. Protection silently widens.

### D4. Withdrawn members are skipped and reported; an all-withdrawn team is refused

Kahu = Tama, Rangi (withdrawn since Friday), Moana. Protecting Kahu adds Tama
and Moana and returns an advisory for Rangi: *"Rangi has withdrawn, so was not
kept apart."*

- The engine refuses withdrawn members per member
  (`addProtectionMember.competitorWithdrawn`) and the draw field excludes them
  anyway, so skipping is consistent — and it must not fail the whole command.
- If **no** member is live there is nobody to keep apart: refuse (proposed
  `protectScoringTeam.noLiveMembers`) rather than create an empty group.
- A member who withdraws *after* being protected needs no action: the group
  keeps the membership and `DeriveProtectedPairs` ignores them.
- Reported through the existing advisories channel, not a new mechanism:
  `Result<T>.Success(value, advisories)` (`src/Soarscore.Domain/Result.cs:69,77`,
  typed `IReadOnlyList<DrawWarning>`), answered by
  `src/Soarscore.Api/Routing/EndpointRouteBuilderExtensions.cs:112-114` as
  `{ value, warnings }` (200) when non-empty, bare value otherwise — exactly as
  `PrescribeDraw.cs:70` and `DrawPhase.cs:72` already do. The UI's client
  already understands the envelope (`src/api/client.ts:19-27`, `Outcome<T>`).

### D5. The whole command is refused while any live phase exists

Proposed `protectScoringTeam.drawExists`, on the same rule as membership edits
(`ProtectionNotFrozen` = `Phases.IsEmpty`, `Competition.cs:3437-3444`) — any
live phase, drawn *or* accepted.

Deliberately stricter than `DefineProtectionGroup`, which has **no** gate: this
composite writes membership, so gating only the adds would let a phase appear
mid-command and leave a group with some of the members and no way to finish
(the UI would have to fan out to repair it, and membership is then frozen).
One refusal rather than half-sync. A press that would be a pure no-op is
refused too, for uniformity — the UI disables the control while frozen.

### D6. A team-linked group is otherwise an ordinary protection group

Same rules, same freeze, same diagnostics — the original story's line, kept.
In the protection panel it carries a hint ("keeps the Kahu scoring team
apart") and its add/remove controls stay available.

Worked consequence: Pete removes Moana from the group (she is away). On Monday
someone presses "Keep this team apart" and Moana is back — the honest cost of
D1's top-up. The team block surfaces the reverse drift so the two views never
silently disagree: *"Moana is kept apart but is no longer on the team."*

Rejected — **hide add/remove for linked groups** ("managed by the team"): a
cleaner mental model, but it stops the group being an ordinary protection
group and forces a team edit to change protection.

### D7. Not a new domain concept (house rule 2)

The glossary's "a protection group is a named set of competitors a generated
draw keeps apart" still describes it exactly. `ScoringTeamRef` is authoring
provenance — documented on the field, not a glossary term. The group never
affects scores, normalisation or classification, and the *draw* still sees only
the protected-pair set (`Competition.cs:1397-1430`).

### D8. Response shape

Value `ProtectionGroupId` (the mint-the-new-entity precedent:
`DefineScoringTeam` / `DefineProtectionGroup` answer with the new id), with
skipped-withdrawn members as advisories (D4). Rejected — a bespoke result view
with added/skipped lists: the engine already has the advisories channel, and
the UI can phrase "3 added" from the group it re-reads.

## Verified facts

Engine (read-only; no commit hash, law 1 — paths relative to the SoarScore2
repo root):

- **`/define-scoring-team` is name-only and never gated.**
  `src/Soarscore.Application/Commands/Competitions/DefineScoringTeam.cs`:
  `record DefineScoringTeam(CompetitionId CompetitionRef, string Name) :
  ICommand<ScoringTeamId>`; the handler mints `ScoringTeamId.New()` and the
  decide owns the name checks. Handler comment: *"No draw gate ever — the draw
  never sees scoring teams (owner decision 6)."* Decide at
  `src/Soarscore.Domain/Competitions/Competition.cs:3209`.
- **`/define-protection-group` is name-only and never gated.**
  `Commands/Competitions/DefineProtectionGroup.cs`; decide at
  `Competition.cs:3223`. Uniqueness is per kind, case-insensitive
  (`Competition.cs:3211-3213` for teams, `:3225-3229` for groups), so a team
  and a group may share a name.
- **`/add-protection-group-member` is one (competitor, group) and *is* gated.**
  Decide at `Competition.cs:3289-3308`; gate `ProtectionNotFrozen(
  "addProtectionMember")` at `:3292`; `ProtectionNotFrozen` at `:3437-3444` is
  `Phases.IsEmpty`. Membership edits reopen only when a rejected draw removes
  the phase.
- **Withdrawn competitors cannot be protected, and need not be.**
  `CompetitorNotWithdrawn` refuses them (`Competition.cs:3295`, helper
  `:3427`), and the draw field already excludes them
  (`Competition.cs:1814-1816`), so `DeriveProtectedPairs` filters to the live
  field anyway (`:1397-1430`).
- **Protection is pairwise.** `DeriveProtectedPairs` (`Competition.cs:
  1397-1430`) builds every unordered pair of a group's live members and hands
  the draw a protected-pair set. The draw's whole view of protection is that
  pair set (`kanban/completed/teams-mvp.md` §Draw wiring, `:199-205`).
- **There is no team↔group link anywhere today.** `ScoringTeam { Id, Name }`
  (`src/Soarscore.Domain/Competitions/Teams.cs:74`) and
  `ProtectionGroup { Id, Name }` (`Teams.cs:86`) carry no cross-reference;
  `ScoringTeamMembership { CompetitorRef, TeamRef, Contributes }` and
  `ProtectionGroupMembership { CompetitorRef, GroupRef }` do not either
  (`Competition.cs:566-572`).
- **Multi-event atomic appends are already precedented.** One command can
  build a `List<IDomainEvent>`, fold mid-handler, and append it all once:
  `Commands/People/LinkSignIn.cs:273-286` (`{ registered, link }` plus an
  optional `grant`), with the fold at `:265` (`Person.Apply(...)`).
  `IEventStore.AppendAsync` takes `IReadOnlyList<IDomainEvent> events` and
  records one actor per append (`src/Soarscore.Application/IEventStore.cs:66-79`).
  `Competition` has typed `Apply` overloads (e.g. `Competition.cs:787-796`) and
  a public generic replay entry point (`Competition.cs:865-869`,
  `Apply(Competition?, CompetitionEvent)`).
- **Success with advisories is a first-class shape.** `Result<T>` carries
  `IReadOnlyList<DrawWarning> Advisories` (`src/Soarscore.Domain/Result.cs:69`;
  `Success(value, advisories)` at `:77`), `DrawWarning(string Code, string
  Message)` is at `CompetitionEvents.cs:104`, and
  `EndpointRouteBuilderExtensions.cs:112-114` emits `{ value, warnings }` for a
  non-empty list and the bare value otherwise. Precedents: `PrescribeDraw.cs:70`,
  `DrawPhase.cs:72`.
- **Policy rows are explicit and fail-closed.** The three neighbouring commands
  are `OrganiserPolicy` (`src/Soarscore.Application/Auth/CommandPolicyTable.cs:
  76-82`), whose totality test fails on any command without a row — a new
  command needs its own row.
- **The owner has already declined bulk fan-out over existing entities.**
  `kanban/completed/pilot-groups.md:139-143`, Out of scope: *"A bulk 'register
  this whole group' command. The picker client fans out over the existing
  `RegisterCompetitor` — one person, one command… A bulk command would
  duplicate that enforcement surface for one fewer round trip."*
  `CreatePilotGroup(string Name, IReadOnlyList<PersonId> Members)` creates one
  new thing with its parts; `AddPilotGroupMember(PilotGroupId, PersonId)` is
  one member per command. This request sits on the first side of that line.
- **Owner decision 6 constrains any ongoing sync.**
  `kanban/completed/teams-mvp.md:78-83`: protection-membership commands refuse
  while any live phase exists; *"Scoring-team commands have **no** draw gate
  ever — the draw never sees scoring teams."*
- **Reads.** `/competition` carries `scoringTeams`, `scoringTeamMemberships`,
  `protectionGroups` and `protectionGroupMemberships`.
  `GetTeamRosters` → `GET /competition-teams` returns `TeamRostersView {
  scoringTeams: ScoringTeamRosterView[], protectionGroups:
  ProtectionGroupRosterView[] }` (`src/Soarscore.Api/Queries/Queries.cs:52`).

UI (this repo, at `745a068`):

- `src/api/client.ts:19-27` — `Outcome<T> { value, warnings }` and
  `Warning { code, message }`; the client already handles the advisories
  envelope ("the warnings envelope that commands with advisories send instead
  of the bare value — OpenAPI documents only the bare shape").
- `src/organise/ScoringTeamsPanel.tsx:312-331` — the define form is name-only;
  `:228-310` `AssignMemberPicker` assigns one member per command; `:68-124` the
  team block (where the protect action and the per-member state will live).
- `src/organise/queries.ts:261-269` `useDefineScoringTeam`; `:205-213`
  `useDefineProtectionGroup`; `:215-233` `useAddProtectionGroupMember` — each
  invalidates `keys.competition(competitionId)` only (law 7).
- `src/organise/ProtectionGroupsPanel.tsx:26` `frozen = livePhase(competition)
  !== undefined`; `:39-55` the freeze `Alert`; `:289-320` the define form stays
  open while frozen.
- `src/organise/explainCommand.ts:83-113` already words every protection and
  team refusal code, including `addProtectionMember.drawExists` and
  `removeProtectionMember.drawExists` (`:87-89`).
- `src/api/schema.d.ts` — generated from the deployed engine; has the three
  commands above, **no** team↔group link, and **no** pilot-group surface (the
  deployed engine predates pilot groups: the live `/openapi/v1.json` has no
  `pilot-group` path either).
- `src/test/fakeEngine.ts:166-173` fake state, `:374-384` routes,
  `:1404-1530` handlers.

## Hand-over to SoarScore2

Standalone section for an agent working in SoarScore2. Paths are relative to
the SoarScore2 repo root. No commit hash is available (the UI never runs git
there); re-verify every `path:line` before acting.

### What

Add one command, `POST /protect-scoring-team`, Organiser-only, that ensures the
named team has a protection group holding the team's current live members
(D1–D8 above). It creates the group on first use, tops it up on later use,
skips withdrawn members with an advisory, and refuses while a phase exists or
when no member is live.

### Why it matters to the UI

The organiser builds a team member by member, so "protect the team" can only
run once the team exists, and it must run over however many members the team
has *then* — repeatedly. The client-side alternatives are all worse:

- Fanning out (define group, then N adds) has no atomicity: a failure part-way
  leaves a group with some of the members and no way to finish it, because
  protection membership freezes the moment a phase exists and **no delete
  command exists** for a group or a team. Half-sync is worse than no sync.
- A client-side batch also breaks UI law 5 (*"never hide a batch of commands
  behind one button"*) unless a second composite is agreed.
- Without a stored link the only team↔group join the client could use is the
  group's **name** — so the name would silently become API surface and a
  manually-created group of a neighbouring name would be adopted by accident.

### Proposed shape (SoarScore2 to settle)

- **Request:** `{ competitionRef, teamRef }` and nothing else. The member list
  is **not** on the wire — the engine reads the team's memberships at execution
  time, so a stale client list cannot mis-protect.
- **Response:** `ProtectionGroupId`, or `{ value, warnings }` when members were
  skipped (D4). The warning type is `DrawWarning` today
  (`CompetitionEvents.cs:104`) — consider whether a non-draw advisory should
  carry that name (`Result<T>.Advisories`, `Result.cs:69`) or whether the type
  is generalised; the envelope itself is settled house shape.
- **Find-or-create:** resolve the team's group **by the stored link** (D2), not
  by name; derive the name only when creating (D3).
- **Members:** add each live member not already in the group; skip withdrawn
  members (advisory per member or one advisory naming them); never remove.
  Multi-group membership is legal, so a member already in another group is no
  obstacle.
- **No-op:** nothing to add → success, and prefer appending **no** events so
  `ExpectedVersion.Exact` is not spent on a no-op.
- **Freeze:** refuse the whole command on `Phases.IsEmpty` not holding
  (`ProtectionNotFrozen`'s rule, `Competition.cs:3437-3444`), including a
  would-be no-op (D5). Proposed `protectScoringTeam.drawExists`.
- **Codes:** proposed `protectScoringTeam.teamNotFound`,
  `protectScoringTeam.noLiveMembers`, `protectScoringTeam.drawExists`, plus a
  member-skipped advisory code. No `alreadyProtected` and no `nameTaken` from
  this command: top-up is idempotent (D1) and the name auto-uniquifies (D3).
- **Link storage (D2):** propose an optional `ScoringTeamRef` on
  `ProtectionGroup` (`Teams.cs:86`) and `ProtectionGroupDefined`, exposed on
  `GET /competition`. Owner has ruled it **authoring metadata, not a new
  domain concept** (D7) — so no glossary entry; document it on the field.
- **Atomicity:** one `AppendAsync` for the whole intent. Two shapes, both
  supported by what exists:
  1. *Minimal:* the handler composes the existing decides —
     `DefineProtectionGroup`, fold it into the loaded competition
     (`Competition.Apply`, `Competition.cs:865-869`), then
     `AddProtectionGroupMember` per live member it does not already hold — and
     appends every event at once. Precedent: `LinkSignIn.cs:273-286`.
  2. *Stated intent:* a new decide that owns the whole intent and returns its
     events, e.g. `Competition.ProtectScoringTeam(teamRef, groupId, at) →
     Result<...>`, so validation and the all-or-nothing rule live in the
     domain. Recommendation: this one — the repo's stated pattern is that the
     decide owns the checks.

### Not requested (and why)

- **No bulk "set up the competition" command.** Registering the field,
  defining teams and defining protection groups are separate intents over
  separate existing entities; the owner settled this shape on 2026-10-17 in
  `kanban/completed/pilot-groups.md:139-143`. The reasoning carries: a bulk
  command duplicates each existing command's enforcement surface, collapses the
  per-append actor record (`IEventStore.cs:69-72`), puts one
  `ExpectedVersion.Exact` across an entire setup, and leaves a batch's defects
  addressed at array indices where the UI branches on stable `error.code`.
  This story asks for exactly one compound intent — the protection group **is**
  the new thing and the team's members are its parts, the
  `CreatePilotGroup(Name, Members)` shape.
- **No team define with members** (`/define-scoring-team { name, members[] }`).
  Members are one-per-command and one-team-per-competitor is enforced in the
  UI; folding members into define would duplicate that enforcement.
- **No ongoing sync.** If team-membership edits also edited protection
  membership, then `/assign-scoring-team-membership` and
  `/clear-scoring-team-membership` would acquire a phase gate by the back door
  (`addProtectionMember.drawExists`), contradicting `teams-mvp.md:82-83`
  decision 6. Top-up on demand instead; the UI shows divergence per member.
- **No rename/delete implications.** Neither is modelled for teams or groups
  (`teams-mvp.md` §Out of scope), so a stored link cannot dangle today. If
  rename ever lands, the link is what makes the group follow the team — worth
  stating now.

### Design questions still open (implementation mechanics)

1. Which atomicity shape — composed decides in the handler, or a decision that
   returns its events (proposed)?
2. Warning type: reuse `DrawWarning` for a non-draw advisory, or generalise it?
3. One advisory per skipped member, or one advisory naming them all?
4. Should the no-op path append nothing (proposed) or a no-change event?
5. Exact code and advisory strings (proposed above) — confirm house wording.
6. Should `/competition-teams` (`TeamRostersView`) also carry the link, or is
   `/competition` the only read the UI needs?

### Acceptance

- [ ] `POST /protect-scoring-team { competitionRef, teamRef }` exists, has its
  own `CommandPolicyTable` row (Organiser-only), and answers with the group id.
- [ ] First press creates the group (derived, uniquified name) and adds every
  live member; one append, so a refusal leaves the competition unchanged.
- [ ] Second press tops up: a member added to the team since the last press is
  added; nothing is ever removed; an already-complete team is a clean no-op.
- [ ] Withdrawn members are skipped and reported as advisories; a team with no
  live members is refused.
- [ ] A live phase (drawn **or** accepted) refuses the whole command,
  including a would-be no-op, with no group created or changed.
- [ ] The team↔group link is stored and readable on `GET /competition`.
- [ ] Existing define/add/remove behaviour and codes unchanged; OpenAPI
  regenerates and the new shapes are documented for the UI.

## SoarscoreUI's part as it lands

`kanban/completed/team-protection-link.md` is rewritten around this command (it
assumed a define-form checkbox that cannot work, since a defined team has no
members). Roughly:

1. `npm run api:generate`; fix what `tsc` flags.
2. `queries.ts`: `useProtectScoringTeam(competitionId)` — one command, one
   `keys.competition(competitionId)` invalidation (law 7), **not** the three
   refetches a composed version would cause; surface `warnings` from
   `Outcome<T>`.
3. `ScoringTeamsPanel`: a per-team "Keep this team apart in the draw" action
   showing the current state ("3 of 4 kept apart") and disabled while
   `livePhase(competition) !== undefined` with the freeze wording; a
   per-member kept-apart state from the link; and the reverse-drift line (D6).
4. `ProtectionGroupsPanel`: label a linked group with its team (D6).
5. `explainCommand.ts`: the new refusal codes in the UI's own words.
   As built, every advisory except `protectScoringTeam.memberSkippedWithdrawn`
   renders `warning.message`; that one is branched on by code so the UI can
   name the member from `subjects[0].id`, because the engine's message is a
   names-free fallback.
6. `fakeEngine.ts` + `scoringTeams.test.tsx`: mirror the command, its gates,
   the top-up, the skip-withdrawn rule and the advisories; cover atomicity and
   the divergence rendering.
7. Browser check at 375 px as Pete against a local engine: build a team,
   protect it, draw, confirm "Kept apart" in the draw review, reject, add a
   member, press again, confirm the top-up and the advisory wording.

## Acceptance (this story)

- [x] SoarScore2 ships `/protect-scoring-team` per its acceptance above, and
  what shipped (the command shape and the OpenAPI document, or its hash) is
  recorded here on unblocking.
- [x] `kanban/completed/team-protection-link.md` is rewritten against the
  shipped shape and moved to `kanban/in-progress/` when that work starts.
- [x] The UI landed in `kanban/completed/team-protection-link.md`; its
  `npm test` (348 tests), `npm run lint` and `npm run build` are clean, and the
  browser pass at 375 px passed.
- [ ] `npm run api:check` clean once the UI's schema change is committed. The
  local engine (`http://127.0.0.1:5199`) and the deployed engine both generate
  `src/api/schema.d.ts` byte for byte.

## What the engine shipped (SoarScore2, 2026-10-20)

The engine story shipped on 2026-10-20 and lives at
`/home/pete/Source/SoarScore2/kanban/completed/ui_protect-scoring-team.md` ·
read its §Delivery notes (2026-10-20) before starting · its §Decisions
inherited from the UI story says D1–D8 are the requirement and the engine
settled only the implementation mechanics, so where those mechanics differ
from what this story assumed, the difference is called out below · every claim
here was re-verified against the engine tree and against this tree at
`7893364`, and the UI citations in this file have **not** moved
(`ScoringTeamsPanel.tsx:79` and `:101`, `DrawPage.tsx:83`,
`client.ts:19-22`).

The served document the UI regenerated from on 2026-10-20 (a local build of
this engine tree) has SHA-256
`8da09e63b40d37635db4116d6b9c4d6c7ef86da5b16cdca6668223d71d60dea4`. The
deployed engine still serves the pre-story document, so `npm run api:check`
against the default URL stays pending that deployment.

### The shipped command

```
POST /protect-scoring-team
{ "competitionRef": { "value": "<competition id>" },
  "teamRef":        { "value": "<scoring team id>" } }
→ 200 "<protection group id>"                   (bare value)
→ 200 { "value": "<protection group id>",
        "warnings": [ { "code": …, "message": …, "subjects": [ … ] } ] }
```

- **Organiser-only**, by its own `CommandPolicyTable` row
  (`CommandPolicyTable.cs:84`); the route is
  `app.MapCommand<ProtectScoringTeam, ProtectionGroupId>("/protect-scoring-team")`
  (`Commands.cs:62`).
- The body carries the two refs and **nothing else** — the member list is not
  on the wire, so a stale client list cannot mis-protect.
- The value is a bare `ProtectionGroupId` (a GUID string), exactly as
  `DefineScoringTeam` / `DefineProtectionGroup` answer (D8). The
  `{ value, warnings }` envelope appears **whenever the advisory list is
  non-empty**; the key is still `warnings`, not `advisories`
  (`EndpointRouteBuilderExtensions.cs:110-114`), so the UI's `Outcome<T>`
  (`src/api/client.ts:24-28`) is unchanged. OpenAPI documents only the bare
  shape — that gap is the existing draw-command one, not new debt.
- One `AppendAsync` for the whole intent, so a refusal leaves the competition
  untouched; a press with nothing missing appends nothing at all (see §No-op
  semantics below).

### The refusals, and the status each one answers with

- `protectScoringTeam.teamNotFound` — **400**, not 404.
- `protectScoringTeam.noLiveMembers` — 400.
- `protectScoringTeam.drawExists` — 400.
- `competition.notFound` — 404.
- `eventStore.concurrencyConflict` — 409.

**`teamNotFound` is 400 and must not be treated as a 404.** The status mapping
only catches a literal `.notFound` suffix
(`EndpointRouteBuilderExtensions.cs:123-125`), so
`protectScoringTeam.teamNotFound` lands in the 400 default — exactly like its
sibling `assignTeamMembership.teamNotFound`. The UI keys its wording on
`error.code`, not on the status (`explainCommand.ts:6-7`), so nothing breaks —
but do not promise a 404 and do not write a status-keyed branch.

The freeze gate runs **first**, before the team is even looked up
(`Competition.cs:3348`), so a frozen competition answers `drawExists` for
*any* team id, valid or not. A rejected draw reopens the command — the
`ProtectionNotFrozen` rule is `Phases.IsEmpty`.

The refusal's `$.teamRef` **path is not observable**: the decide builds the
Defect with that path, but `Result.Failure(code, message)` drops the Defect,
exactly as every sibling decide does. The client sees ProblemDetails
`title: "protectScoringTeam.teamNotFound"` plus the message, and no `defects`
extension. The house pattern was kept rather than diverging for one command.

### The advisory contract — and what it reverses

The engine's advisory type was renamed `DrawWarning` → `Advisory`, because it
now carries a non-draw producer's advisories too, and it gained an optional
subject list:

```csharp
public sealed record Advisory(
    string Code,
    string Message,
    IReadOnlyList<AdvisorySubject>? Subjects = null);
public sealed record AdvisorySubject(string Kind, Guid Id);
```

(`CompetitionEvents.cs:106,117`.) For this command the wire form is:

```json
{ "code": "protectScoringTeam.memberSkippedWithdrawn",
  "message": "Competitor #4 has withdrawn, so was not kept apart.",
  "subjects": [ { "kind": "competitor", "id": "<competitor id>" } ] }
```

- **One advisory per skipped member**, each carrying exactly one subject. A
  member who withdrew *after* they were already protected gets **no** advisory
  — they were kept apart once, and the draw ignores them now — so the advisory
  set is "withdrawn team members that are **not** in the linked group", not
  "withdrawn team members".
- `subjects[0].id` is the one id on the wire **not** wrapped in `{ value }`:
  it is a labelled tuple (`kind` + `id`), not an id record. `kind` is a closed
  token — `"competitor"` — and an unknown token reaching the UI is a UI
  defect, not a forward-compat branch.

**This reverses one line in this story.** §SoarscoreUI's part as it lands,
item 5 says:

> Advisories are rendered from the engine's `warning.message`; the UI never
> switches on an advisory code.

That line still holds for every other advisory — the draw's own warnings are
still rendered from their message, and `DrawPage.tsx:83-89` still filters on
`warning.code` only to split them into amber and blue. But it **does not hold**
for `protectScoringTeam.memberSkippedWithdrawn`. The engine's message is a
names-free fallback, because a `Competition` decide cannot resolve people
(`Competition.cs:3464-3465`; a `Competitor` carries `CompetitorNumber`, not a
name). The engine will never write "Rangi"; it writes `Competitor #n`. So the
UI owns the wording for this code:

- branch on `code`;
- take `subjects[0].id` — the competitor id;
- render the name from the competitor-id → name map the UI **already builds**:
  `ScoringTeamsPanel.tsx:79` (`nameOf`, from `useRoster`), with the
  `Competitor #n` fallback at `:101`.

D4's worked example survives intact, because the UI is the one that can say
it: *"Rangi has withdrawn, so was not kept apart."* The engine's `message`
stays as the fallback for anything the UI does not recognise, and as the
audit text in the event log — but the UI must not parse it, and must not show
it for this code.

(`explainCommand.ts`'s "the UI branches on the code, never on the text" law is
about *command failures*; it corroborates this, it does not govern it. The
advisory wording lives with the panel that shows the advisories.)

### The type and schema changes the UI absorbs

- The OpenAPI **schema component** `DrawWarning` is renamed `Advisory`
  (`src/api/schema.d.ts:6392` today). Regenerate (`npm run api:generate`)
  and update:
  - `src/organise/DrawPage.tsx:83` — `Schema<'DrawWarning'>[]` becomes
    `Schema<'Advisory'>[]`;
  - the `warnings?` reference in `src/api/schema.d.ts:6761`
    (`components["schemas"]["DrawWarning"][]` → `…["Advisory"][]`).
- The JSON **payload** shape of every existing advisory is unchanged —
  serialisation is by property name, so only the schema component moved. The
  engine's draw-warning suites pass unchanged apart from the type name.
- The UI's own `Warning` type is hand-written, not generated
  (`src/api/client.ts:19-22`), so it gains the subject list by hand:
  `subjects?: { kind: string; id: string }[] | null`. The `null` is not
  optional politeness — see the two null policies below.
- `ProtectionGroup` (the schema component) gains a nullable
  `scoringTeamRef?: ScoringTeamId | null`, and so does
  `ProtectionGroupRosterView`.

Two null policies land in the regenerated types. Both are **additive** — the UI
ignores unknown fields — but both are visible, so the UI's types must tolerate
them:

- On the **API path**, an advisory with no subject carries `"subjects": null`.
  The API copies only the converters from the ingestion options, not the
  `WhenWritingNull` ignore condition (`Composition.cs:78-91`), so every draw
  warning in a `{value, warnings}` response now carries `"subjects": null`.
- On the **API path**, an **unlinked** protection group carries
  `"scoringTeamRef": null`. On the **event** path the null is omitted
  (`EventJson.cs:52-57`), so stored payloads are byte-identical to before and
  an old `protectionGroupDefined` payload still folds to `null`.

There is **no checked-in OpenAPI document** in the engine repo —
`/openapi/v1.json` is generated at runtime — so "OpenAPI regenerates" means
the *served* document gains the path and renames the component. The UI must
regenerate against an engine **running this story**; the deployed engine the
current `schema.d.ts` was cut from has neither the path nor the `Advisory`
component.

### The link, and the read it rides on

`ProtectionGroup.ScoringTeamRef` — `ScoringTeamId?`, nullable and
deliberately **not** `required`, so an old payload without it deserialises to
`null` (`Teams.cs:101`) — is stored by the engine and readable on **both**
reads:

- `GET /competition` → `competition.protectionGroups[].scoringTeamRef`
  (`{"value": "<uuid>"}` or `null`). The query returns the folded aggregate
  (`GetCompetition.cs:21`), so the field rides along with no query change.
- `GET /competition-teams` → `protectionGroups[].scoringTeamRef`
  (`ProtectionGroupRosterView` gained the field, `GetTeamRosters.cs:33,75`).

**That answers open design question 6: the UI needs no new read.** The UI
reads its protection groups from `GET /competition`
(`ProtectionGroupsPanel.tsx:25`), so the link arrives on the read the UI
already has; `/competition-teams` carries it too, but the UI does not call
that endpoint today and must not start to.

### No-op semantics

A press with nothing missing appends **nothing** — no events, so no
`ExpectedVersion.Exact` is spent — and the handler returns before
`AppendAsync` (`ProtectScoringTeam.cs:44-47`). But it **still reports the same
advisories**, because the advisory set describes the team's *state* (which live
members it cannot protect), not the delta that press caused.

Two consequences the UI must honour:

- Two consecutive presses on an unchanged state answer **identically**. The UI
  must not suppress the warning on a no-op just because nothing changed — that
  would make the second press read as "all good" while a member is still
  unprotected.
- The press result and the UI's per-member "not kept apart" line must
  **agree**. They are two views of one state, on one screen; if the press says
  "Rangi was not kept apart" and the member row says nothing, the UI
  contradicts itself.

A **refusal** drops the advisory list: `Result.Failure` carries none
(`Result.cs:79-80`), so an all-withdrawn team answers with `noLiveMembers` alone
and no skipped-member list. That is accepted at the engine; the UI reads
withdrawals from the roster anyway (it already flags `withdrawn` per member at
`ScoringTeamsPanel.tsx:115`).

### The derived name

`"<team> (team)"` on the first press. If that name is taken, the **smallest
free integer ≥ 2**: `"<team> (team) 2"`, `"<team> (team) 3"`, … The comparison
is case-insensitive (`OrdinalIgnoreCase`) and runs against **protection groups
only** — a scoring team with the same name is irrelevant. The suffix is
re-derived from the base each time; the numbering continues from nothing, and
there is no cap and no `nameTaken` failure (`Competition.cs:3563-3582`).

The name is cosmetic: the link is the join. A manually created group called
`"Kahu (team)"` is **not** adopted — the engine finds the team's group by
`ScoringTeamRef` only, so it creates a *new* linked group with the next free
suffix. Two consequences for the UI: the group name is not the team's
protection state (never infer the link from a name the UI reads), and an
existing linked group keeps whatever name it has — the name is derived
**only** when the group is created, so a group whose name came from some
other route is topped up under that name, never renamed.

### The open design questions, answered

1. **Atomicity shape** → a new decide owns the whole intent:
   `Competition.ProtectScoringTeam(teamRef, newGroupId, at)`
   (`Competition.cs:3338`) returns a decision carrying the ordered events, and
   the handler does one `AppendAsync`. Not a handler-composed fan-out over
   `DefineProtectionGroup` + `AddProtectionGroupMember` — that was considered
   and rejected, because the checks and the name derivation would leak into
   the Application layer.
2. **Warning type** → **generalised**: `DrawWarning` → `Advisory`, now
   carrying a non-draw producer's advisories.
3. **One advisory per skipped member, or one naming them all?** → **one per
   skipped member**, each with exactly one subject.
4. **Should the no-op append nothing, or a no-change event?** → **nothing**.
   No events, no version spent.
5. **Exact code and advisory strings** → the codes above, and the advisory
   message is the engine's names-free fallback — the UI words its own.
6. **Which read carries the link?** → **both**. The UI needs no new read.

### Everything else that differs from this story's assumptions

- **The advisory code is new, not `addProtectionMember.competitorWithdrawn`.**
  D4 said the engine "refuses withdrawn members per member
  (`addProtectionMember.competitorWithdrawn`)"; the shipped code does not
  reuse that code. It skips the member and raises
  `protectScoringTeam.memberSkippedWithdrawn` as an **advisory**. The UI's
  `explainCommand.ts` already words `addProtectionMember.competitorWithdrawn`
  (`:94-95`); the new code is a different thing and needs its own wording —
  and because it is an advisory it belongs with the advisories, not with the
  command-failure switch.
- **`noLiveMembers` is literal D4**: refused even when the team already has a
  linked group, because "a team with no live members is refused" and a success
  there would report work it cannot do.
- **Two organisers pressing at once**: one wins, the loser gets
  `eventStore.concurrencyConflict` (409). There is no retry loop. Two linked
  groups for one team are impossible by construction — the link is only ever
  written by this command, which finds by link before it creates.
- **A member removed from the team stays in the group** — D1's accepted
  consequence, unchanged. The engine does **no** reverse-drift detection
  ("kept apart but no longer on the team"); D6's line is still the UI's to
  derive from the two reads.
- **The freeze gate is checked before the team exists** (see the refusal
  order above): the UI's disabled-while-frozen control is the right guard, but
  the wording order matters — "reject the draw first" beats "no such team".
- **The engine's advisory equality is reference-based on the subject list** —
  a record with a list member compares that member by reference, so two
  advisories with equal subjects are not equal. Engine-side only, but it is
  why the engine's own tests assert on `code` and `subjects` contents; the
  UI's `fakeEngine` should mirror the *payload*, not the equality.
- **The `Advisory` rename is a schema-component rename, not a JSON change** —
  every existing draw warning's payload is unchanged, so the UI's draw-warning
  rendering needs no edit beyond the type name.
