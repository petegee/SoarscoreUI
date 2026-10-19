# Story — Team protection link (Organise)

**Status:** Blocked — on the engine
(`kanban/blocked/ss_protect-scoring-team.md`)
· **Raised:** 2026-10-19 (new scope found during `scoring-teams.md` build; never
added there silently) · **Revised:** 2026-10-20 — the define-form checkbox
could not work (a defined team has no members); the action moved to the team
block and now needs one engine command

## What

On an existing scoring team, one action — **"Keep this team apart in the draw"**
— that makes the team's members a protection group, so the generated draw keeps
every pair of clubmates apart.

It is a **repeatable top-up**, not a one-time switch:

- first press creates the team's protection group and adds every live member;
- later presses add any members who joined the team since, and change nothing
  else;
- a press with nothing missing is a harmless no-op.

The group is otherwise an ordinary protection group: same rules, same freeze on
the draw, same diagnostics, and it stays editable in the protection panel.

The whole action is **one engine command**, `POST /protect-scoring-team`
(handed over in `kanban/blocked/ss_protect-scoring-team.md`). Without it, the
UI would have to fan out over the group-definition command and one add per
member, with no atomicity and no link it can trust — see "Why this changed"
below.

## Why it matters

Club and national events routinely want clubmates both on one scoring team
*and* kept apart in the draw. Today the organiser enters them twice: once as a
team, once as a protection group. One press should do both, and keep doing it
as the team grows during the day.

## Blocking note (2026-10-20)

Parked on `kanban/blocked/ss_protect-scoring-team.md`. Nothing here can be
built before `POST /protect-scoring-team` ships: the commands that exist today
(`/define-protection-group`, `/add-protection-group-member`) cannot be
composed behind one button without breaking UI law 5, and a fan-out has no
atomicity — a failure part-way leaves a group with some of the members, and
neither a group nor a team can be deleted.

**Why this changed.** The raised version put a checkbox on the define-team
form. A team is born with no members: `/define-scoring-team` takes only
`{competitionRef, name}`, and members are assigned afterwards, one per
command. So at define time there was nobody to add to a protection group — the
third step was a no-op. Moving the action to the team block fixes the
semantics, and makes the repeat case (a latecomer joining the team) the
ordinary case rather than an afterthought.

Withdrawn from the raised plan: the define-form checkbox (WI-1), the
three-command `useDefineScoringTeamWithProtection` orchestration (WI-2) and the
checkbox freeze (WI-3). Replaced by the plan below.

Decisions settled with the owner on 2026-10-20 (worked examples in the
hand-over): idempotent top-up, a stored team↔group link, a derived
auto-uniquified group name, withdrawn members skipped with an advisory, the
whole command refused while any live phase exists, and the group otherwise
ordinary.

## Before starting

- **Depends on** `kanban/blocked/ss_protect-scoring-team.md` landing (the
  command, the stored link on `/competition`, and the codes).
- **Depends on** the code from `scoring-teams.md` and `protection-groups.md` —
  both built and verified (`scoring-teams.md` awaits review;
  `protection-groups.md` is completed).
- Read the hand-over's D1–D8: they are the behaviour this plan renders.
- Integrators guide §5, Phase A (draw protection: define groups before any
  draw; a rejected draw removes the phase and reopens editing).

## Plan

**What the engine will give us** (as handed over; re-verify the shipped shape
before building):

- `POST /protect-scoring-team { competitionRef, teamRef }` → `ProtectionGroupId`,
  or `{ value, warnings }` when a member was skipped.
- A stored link from the protection group to the team, exposed on
  `GET /competition` alongside `protectionGroups` and
  `protectionGroupMemberships` (field name per the shipped schema; the
  hand-over proposes `scoringTeamRef`).
- Refusals while any live phase exists (`protectScoringTeam.drawExists`), when
  the team is gone (`teamNotFound`), and when no member is live
  (`noLiveMembers`).
- Withdrawn members skipped, reported as advisories. The engine writes
  advisories for people; the UI renders `warning.message` as it arrives and
  never branches on the advisory code.

**WI-1, the command** (`src/organise/queries.ts`):

- `useProtectScoringTeam(competitionId)`:
  `mutate(teamRef: Schema<'ScoringTeamId'>)` sends
  `{ competitionRef: { value: competitionId }, teamRef }` (law 5: one user
  action, one command).
- Invalidates `keys.competition(competitionId)` only (law 7). The group,
  its memberships and the link all live in `/competition`; no draw key can
  change (the command is refused while a phase exists), and the roster and
  competition summaries are untouched.
- Returns `Outcome<ProtectionGroupId>` (`src/api/client.ts:19-27`), so the
  caller can render `warnings` for skipped members — no new client machinery.

**WI-2, the team block** (`ScoringTeamsPanel.tsx:68-124`):

- Find the team's group by the stored link — never by name:
  `(competition.protectionGroups ?? []).find((group) => group.scoringTeamRef?.value === team.id.value)`.
  Read its members from `protectionGroupMemberships`.
- A state line under the team name. Counts use **live current team members
  only**: `N` = live members present in the linked group, `M` = live members
  on the team. Withdrawn members and group members no longer on the team are
  excluded from both (the drift line below covers the latter).
  - team has no members at all → keep the existing "No one in this team yet."
    line and show no state line;
  - members exist but none live (`M = 0`) → "No live members, so there is no
    one to keep apart." — the button stays enabled and the engine's refusal
    explains;
  - no group yet (`M > 0`) → "Not kept apart in the draw yet.";
  - group present, some missing → "Kept apart: N of M live members." (`member`
    when `M = 1`);
  - complete (`N = M > 0`) → "All M live members are kept apart." (`M = 1`:
    "The live member is kept apart.").
- A per-member badge in `MemberRow` (`:126-226`): **Kept apart** / **Not kept
  apart**, derived from the group's memberships. A withdrawn member keeps only
  its existing **Withdrawn** badge — the command skips them, so a kept-apart
  state would mislead.
- The action: a `Button` labelled **"Keep this team apart in the draw"**, with
  `aria-label` naming the team — "Keep this team apart in the draw — Kahu" —
  so repeated buttons on the page are distinguishable while the accessible
  name still contains the visible label (tests find it within the team block).
  The state line carries whether it will create, top up or do nothing.
  Pressing it sends one command for the whole team (`team.id`).
- On success, if every live member was already in the group before the press,
  show `Text size="xs" c="dimmed" role="status"`: "Nothing to add — every live
  member is already kept apart." Show it only while the team is still complete;
  it clears on the next press. Other successful presses need no message: the
  re-read state line is the confirmation.
- **Frozen** (`livePhase(competition) !== undefined`): the button is disabled
  with the canonical freeze sentence beside it — "Membership is frozen while a
  draw exists. Reject the draw first, then edit, then redraw."
  (`explainCommand.ts:89`) — and a link to the Draw page; no second `Alert`
  (law 6: disable only on a structural refusal; the phase is it). Nothing else
  is pre-blocked: a team with no live members is sent and explained by the
  engine, as blank names are elsewhere.
- Errors as `Text size="xs" c="red" role="alert"` through
  `explainCommandFailure`; advisories as `Text size="xs" c="orange"`, the
  engine's own words, following the warning pattern in
  `src/score/EntryResult.tsx:89-93`. Key each advisory by its index in
  `warnings` (or another guaranteed-unique key), not `warning.code`:
  per-member advisories may share a code. Advisories can accompany a top-up or
  a no-op (for example a withdrawn member already in the group); render them
  either way and leave the state line alone.
- **Reverse drift** (the cost of top-up-only, D1/D6): if the group holds
  someone no longer on the team, say so — "Moana is kept apart but is no longer
  on the team." Name resolved from the roster, like every other row.
- Phone first at 375 px: the state line and button sit in the existing stacked
  block; badges wrap with the row (`wrap="wrap"` as today), nothing new
  overflows.

**WI-3, the protection panel hint** (`ProtectionGroupsPanel.tsx`):

- For a group carrying a team link, show "keeps the <team name> scoring team
  apart" beside the group name (team name from `competition.scoringTeams`).
- Align the freeze `Alert` (`:43`) to the canonical sentence at
  `explainCommand.ts:89` — the same one the team block and
  `protectScoringTeam.drawExists` use — so the page says one thing. This is one
  line of copy, not a behaviour change; update its assertion
  (`protectionGroups.test.tsx:276`).
- Keep every control as it is: the group is ordinary (D6). A manual removal is
  restored by the team's next press, and the team block's reverse-drift line
  makes that visible rather than silent.

**WI-4, refusals in plain words** (`src/organise/explainCommand.ts`; branch on
`code`, never on `detail`):

- `protectScoringTeam.teamNotFound` → "That team is gone. Look again."
- `protectScoringTeam.noLiveMembers` → "No one on this team is flying, so there
  is no one to keep apart."
- `protectScoringTeam.drawExists` → the canonical freeze sentence
  ("Membership is frozen while a draw exists. Reject the draw first, then edit,
  then redraw."), the same one the team block's disabled notice and the
  protection panel's `Alert` use.
- Shared `auth.*`, `eventStore.concurrencyConflict` and `network.unreachable`
  are already covered and are reused, not reworded.
- Advisories need no `switch`: the message arrives written for people.

**WI-5, tests** (`src/test/fakeEngine.ts`, `src/organise/scoringTeams.test.tsx`):

- The fake already models scoring teams, protection groups and their
  memberships (`fakeEngine.ts:166-173`, handlers `:1404-1530`). Add the link
  field to its protection groups, emit it on `/competition` (`:916-920`), and
  add `POST /protect-scoring-team` mirroring the shipped engine: find by link,
  create with the derived uniquified name, add the missing live members, skip
  withdrawn ones with the advisory shape the shipped engine settles (per-member
  or one aggregate, hand-over Q3), refuse while a phase exists, refuse with no
  live member, never remove, no-op success. If it is per-member, the fake uses
  one code per skipped member.
- Cases:
  - first press creates the group and adds every live member, sending the exact
    body `{ competitionRef, teamRef }`;
  - a second press after a member joins adds only that member and sends one
    command;
  - a press with nothing missing succeeds, sends one command, shows "Nothing
    to add — every live member is already kept apart.", and changes nothing
    else;
  - a withdrawn member is skipped, the advisory is rendered, the count excludes
    them, and the other members are still added; when the engine sends one
    advisory per skipped member, two skipped members both render (same code, no
    duplicate-key loss);
  - an all-withdrawn team shows "No live members, so there is no one to keep
    apart."; pressing is refused in the UI's own words, creates no group and
    leaves an existing linked group unchanged;
  - a manually created group with the derived name (`"Kahu (team)"`) holding
    other competitors does **not** make the team look protected; pressing
    creates a second group, `"Kahu (team) 2"`;
  - removing a member in the protection panel and pressing again restores that
    member;
  - two teams on one page: the actions name their team, and protecting one
    leaves the other's state alone;
  - frozen (drawn but *unaccepted*, and accepted) disables the button, shows
    the canonical reason and the Draw link, and sends no command;
  - rejecting the draw re-enables it;
  - badges follow the link (member on team but not in the group → "Not kept
    apart"); the reverse-drift line appears;
  - the protection panel labels a linked group, aligns its freeze wording, and
    leaves the group's controls usable;
  - each mutation invalidates then re-reads `/competition` and nothing else;
  - the three `protectScoringTeam.*` codes are worded in `explainCommand`
    (`teamNotFound`, `noLiveMembers`, `drawExists`);
  - organisers only (the page's existing gate), and nothing class-specific.

**WI-6, verify and ship:**

- Browser at 375 px, as Pete, against a local engine in `mock` mode, once the
  engine has shipped the command: define Kahu, add Tama and Rangi → press →
  group exists and both badges read "Kept apart"; add Hine → press again →
  only Hine is added; withdraw Rangi → press → the advisory names him and the
  rest are unaffected; draw → the Draw review's "Kept apart" section reports
  the result; reject the draw → the button reopens; remove a member from the
  team → the reverse-drift line appears; the protection panel shows the hint
  and still lets the group be edited.
- Then `npm test`, `npm run lint`, `npm run build`, `npm run api:check` clean.

## Out of scope

- **Ongoing sync.** Team-membership edits do not write protection membership;
  that would give scoring-team commands a draw gate by the back door, against
  decision 6 in SoarScore2's `teams-mvp.md`. Top-up on press is the substitute,
  with divergence visible on the team block.
- **Protecting after a draw.** Membership is frozen while any phase exists;
  reject the draw first. The button says so.
- **Renaming or deleting a team or a group** — the engine models neither.
- **A bulk "set up the competition" command.** Declined engine-side; see the
  hand-over's "Not requested (and why)".
- **Protection groups without teams** — already `protection-groups.md`.
- **Pilot groups** — the engine code has them (`/create-pilot-group`,
  `/pilot-groups`), but the deployed engine we generate from, and therefore our
  schema, do not yet expose them. They are the natural home for "enter the
  whole field from a shortlist", but the UI has no surface for them yet. A
  separate story if wanted; not this one.

## Acceptance

- [ ] `POST /protect-scoring-team` ships and `npm run api:generate` is run; on
  unblocking the story records the shipped shape and the deployed OpenAPI
  document (or its hash) — a commit hash is unavailable to us under law 1.
- [ ] One press on a team creates its protection group and adds every live
  member; a later press adds only the members who joined since.
- [ ] The state line counts live current team members only. An all-withdrawn
  team says so; pressing is refused and creates no group and changes no
  existing one.
- [ ] A press with nothing missing succeeds, says so, and changes nothing.
- [ ] Per-member kept-apart state is read from the stored link, not from a
  name; a member added later shows as not kept apart until the next press.
- [ ] Withdrawn members are skipped and the engine's advisory is shown;
  an all-withdrawn team's refusal is explained in the UI's own words.
- [ ] While any live phase exists the button is disabled with the freeze
  reason and a link to the Draw page, and no command is sent.
- [ ] The protection panel labels a linked group and leaves it ordinary.
- [ ] Tests, lint, build and `api:check` clean; 375 px browser pass as Pete.
