# Story — Team protection link (Organise)

**Status:** Completed 2026-10-20 — implemented, tested and checked in the
browser at 375 px. `api:check` against the deployed engine stays pending that
engine build's deployment; the local engine's document is byte-identical to
`src/api/schema.d.ts`. The engine shipped `POST /protect-scoring-team` on
2026-10-20 and this plan was rewritten against the shipped shape the same day.
· **Raised:** 2026-10-19 (new scope found during `scoring-teams.md` build;
never added there silently) · **Revised:** 2026-10-20 — the engine landed and
its as-built shape differs from the original plan in the places called out
below · **Engine story:** `kanban/completed/ss_protect-scoring-team.md` (§What
the engine shipped) · **UI at:** `55059ac`

## What

On an existing scoring team, one action — **"Keep this team apart in the
draw"** — that makes the team's members a protection group, so the generated
draw keeps every pair of clubmates apart.

It is a **repeatable top-up**, not a one-time switch:

- first press creates the team's protection group and adds every live member;
- later presses add any members who joined the team since, and change nothing
  else;
- a press with nothing missing is a harmless no-op that still reports anyone
  it cannot protect.

The group is otherwise an ordinary protection group: same rules, same freeze
on the draw, same diagnostics, and it stays editable in the protection panel.

The whole action is **one engine command**, `POST /protect-scoring-team`
(handed over in `kanban/completed/ss_protect-scoring-team.md`). Without it, the
UI would have to fan out over the group-definition command and one add per
member, with no atomicity and no link it can trust.

## Why it matters

Club and national events routinely want clubmates both on one scoring team
*and* kept apart in the draw. Today the organiser enters them twice: once as a
team, once as a protection group. One press should do both, and keep doing it
as the team grows during the day.

## The engine it builds on (shipped 2026-10-20)

Read `kanban/completed/ss_protect-scoring-team.md` §What the engine shipped
before starting. The facts this plan renders:

- **Route.** `POST /protect-scoring-team`, Organiser-only, body
  `{ competitionRef: { value }, teamRef: { value } }` and nothing else. The
  member list is never on the wire; the engine reads the team's memberships at
  execution time.
- **Response.** The bare `ProtectionGroupId` (no envelope), or
  `{ value, warnings }` whenever the advisory list is non-empty. The key is
  `warnings`, not `advisories`, so the UI's existing `Outcome<T>`
  (`src/api/client.ts:24-28`) already understands it.
- **Refusals.** `protectScoringTeam.drawExists` (400),
  `protectScoringTeam.teamNotFound` (**400, not 404**),
  `protectScoringTeam.noLiveMembers` (400), `competition.notFound` (404), and
  the shared `eventStore.concurrencyConflict` (409). The freeze gate runs
  first, before the team is looked up.
- **Advisories.** One per skipped withdrawn member:
  `{ code: "protectScoringTeam.memberSkippedWithdrawn", message, subjects: [
  { kind: "competitor", id } ] }`. A withdrawn member who is **already** in
  the linked group gets no advisory. A refusal carries no advisories at all.
- **No-op semantics.** A press with nothing missing appends no events and
  changes nothing, but still returns the same advisories, because they describe
  the team's state rather than the press's delta.
- **The link.** `ProtectionGroup.scoringTeamRef` (nullable) is stored and rides
  on `GET /competition`, which the panel already reads. No new read is needed,
  and `/competition-teams` must not be called.
- **The name is cosmetic.** On creation the group is named `"<team> (team)"`,
  auto-uniquified to the smallest free `" 2"`, `" 3"`, … The link is the join.
  A manually created group with the same name is **not** adopted, and a linked
  group that already has another name is never renamed.
- **Reverse drift is the UI's to derive.** The engine never removes anyone from
  the group, and does not detect "kept apart but no longer on the team".

### What this reverses in the raised plan

- **Advisory wording.** The raised plan said "render `warning.message`, never
  branch on the advisory code". That still holds for every other advisory, but
  **not** for `protectScoringTeam.memberSkippedWithdrawn`: the engine's message
  is a names-free fallback (`Competitor #4 has withdrawn…`) because a
  `Competition` decide cannot resolve people. The UI owns this wording and
  resolves the name from `subjects[0].id`.
- **`DrawWarning` → `Advisory`.** The schema component was renamed. Existing
  draw-warning payloads are unchanged; only the type name moved.
- **Two null policies.** On the API path an unlinked group carries
  `"scoringTeamRef": null`, and an advisory with no subject carries
  `"subjects": null`. Both are additive and both must be tolerated.
- **No-op advisories.** The raised plan assumed a no-op could simply say
  "nothing to add". It can say that **and** must still show the skipped-member
  advisories.

## Before starting

- `npm run api:generate` must be run against an engine **running this build**
  (the deployed engine predates the command). See WI-0.
- Depends on the code from `scoring-teams.md` and `protection-groups.md` —
  both built (`scoring-teams.md` awaits review; `protection-groups.md` is
  completed).
- Read the hand-over's D1–D8: they are the behaviour this plan renders.
- Integrators guide §5, Phase A (draw protection: define groups before any
  draw; a rejected draw removes the phase and reopens editing).

## Plan

### WI-0 — regenerate the schema and absorb the rename

**Done 2026-10-20** (against a local engine build; the deployed engine still
serves the old document):

- [x] `api:generate` run against `http://127.0.0.1:5199` — a local build of the
  engine tree, copied to `/tmp` so nothing was written into the SoarScore2
  repo (law 1). The served document's SHA-256 is
  `8da09e63b40d37635db4116d6b9c4d6c7ef86da5b16cdca6668223d71d60dea4`.
- [x] `src/organise/DrawPage.tsx:83` now takes `Schema<'Advisory'>`; the
  `warnings?` reference in `schema.d.ts` followed regeneration, and
  `npx tsc -b` is clean.
- [x] `ProtectionGroup` gained `scoringTeamRef?: ScoringTeamId | null`.
  `ProtectionGroupRosterView` gained it too, but the UI never calls that
  endpoint and must not start.
- [x] The generated diff also brought the pilot-group surface the local engine
  is ahead on (`/create-pilot-group`, `/rename-pilot-group`,
  `/add-pilot-group-member`, `/remove-pilot-group-member`,
  `/delete-pilot-group`, `/pilot-groups`, `/pilot-group`, with their schemas).
  It is generated type surface only: build no UI for it here.
- [x] `npm run api:check` uses the deployed URL by default, so it can only pass
  once this engine build is deployed. Recorded: generating from
  `http://127.0.0.1:5199` is byte-identical to `src/api/schema.d.ts`; the
  default check fails against the older deployed document, which has no
  `/protect-scoring-team`. With `ENGINE_URL` pointed locally, `api:check`
  still exits 1 because the script ends in `git diff --exit-code` and the
  schema change is uncommitted; that is a worktree-state result, not drift.

`npm run lint` and `npm test` (318 tests) are clean at the regenerated schema.

### WI-1 — the command (`src/organise/queries.ts`)

- `useProtectScoringTeam(competitionId)`:
  `mutate(teamRef: Schema<'ScoringTeamId'>)` sends
  `{ competitionRef: { value: competitionId }, teamRef }` (law 5: one user
  action, one command).
- Invalidates `keys.competition(competitionId)` only (law 7). The group, its
  memberships and the link all live in `/competition`; no draw key can change
  (the command is refused while a phase exists), and the roster and competition
  summaries are untouched.
- Returns `Outcome<Schema<'ProtectionGroupId'>>`, so the caller can render the
  press's `warnings` — no new client machinery.

### WI-2 — the team block (`src/organise/ScoringTeamsPanel.tsx:68-124`)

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
    one to keep apart.";
  - no group yet (`M > 0`) → "Not kept apart in the draw yet.";
  - group present, some missing → "Kept apart: N of M live members." (`member`
    when `M = 1`);
  - complete (`N = M > 0`) → "All M live members are kept apart." (`M = 1`:
    "The live member is kept apart.").
- A per-member badge in `MemberRow` (`:126-226`): **Kept apart** / **Not kept
  apart**, derived from the linked group's memberships. A withdrawn member
  keeps only its existing **Withdrawn** badge — the command skips them, so a
  kept-apart state would mislead.
- The action: a `Button` labelled **"Keep this team apart in the draw"**, with
  `aria-label` naming the team — "Keep this team apart in the draw — Kahu" —
  so repeated buttons on the page are distinguishable while the accessible
  name still contains the visible label (tests find it within the team block).
  Pressing sends one command for the whole team (`team.id`). The button stays
  enabled for a team with no live members; the engine refuses and
  `explainCommandFailure` says why.
- **Advisories on success** (top-up **and** no-op):
  - branch on `warning.code`;
  - for `protectScoringTeam.memberSkippedWithdrawn`, take `subjects?.[0]?.id`,
    resolve the name from the existing `nameOf` map (`:79`), fall back to
    `Competitor #n` (`:101`) and render the UI's own sentence —
    *"Rangi has withdrawn, so was not kept apart."* Never show or parse the
    engine's `message` for this code. The one exception is defensive: if a
    payload carries no subject id at all (the shipped engine always supplies
    one), fall back to `warning.message` rather than inventing a name;
  - every other code renders `warning.message` as it arrives;
  - key each advisory by its index in `warnings` (per-member advisories share a
    code);
  - keep them visible until the next press; clear them when a press fails, so a
    stale warning never sits beside an error.
- On success, if every live member was already in the group before the press,
  show `Text size="xs" c="dimmed" role="status"`: "Nothing to add — every live
  member is already kept apart." Show it only while the team is still complete;
  it clears on the next press. Advisories still render alongside it.
- The press result and the per-member line must agree: both are views of one
  state, on one screen.
- **Frozen** (`livePhase(competition) !== undefined`): the button is disabled
  with the canonical freeze sentence beside it — "Membership is frozen while a
  draw exists. Reject the draw first, then edit, then redraw."
  (`explainCommand.ts:89`) — and a link to the Draw page; no second `Alert`
  (law 6: disable only on a structural refusal; the phase is it). Nothing else
  is pre-blocked: a team with no live members is sent and explained by the
  engine, as blank names are elsewhere.
- Errors as `Text size="xs" c="red" role="alert"` through
  `explainCommandFailure`.
- **Reverse drift** (the cost of top-up-only, D1/D6): if the group holds
  someone no longer on the team, say so — "Moana is kept apart but is no longer
  on the team." Name resolved from the roster, like every other row.
- Phone first at 375 px: the state line and button sit in the existing stacked
  block; badges wrap with the row (`wrap="wrap"` as today), nothing new
  overflows.

### WI-3 — the protection panel hint (`ProtectionGroupsPanel.tsx`)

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

### WI-4 — refusals in plain words (`src/organise/explainCommand.ts`)

Branch on `code`, never on `detail` or HTTP status:

- `protectScoringTeam.teamNotFound` → "That team is gone. Look again."
  (this arrives as 400);
- `protectScoringTeam.noLiveMembers` → "No one on this team is flying, so there
  is no one to keep apart.";
- `protectScoringTeam.drawExists` → the canonical freeze sentence
  ("Membership is frozen while a draw exists. Reject the draw first, then edit,
  then redraw."), the same one the team block's disabled notice and the
  protection panel's `Alert` use.
- Shared `auth.*`, `eventStore.concurrencyConflict` and `network.unreachable`
  are already covered and are reused, not reworded.
- **Do not** add `protectScoringTeam.memberSkippedWithdrawn` here: it is an
  advisory, not a command failure, and its wording lives with the panel.

### WI-5 — tests (`src/test/fakeEngine.ts`, `src/organise/scoringTeams.test.tsx`)

- Add `scoringTeamRef` to the fake's protection groups; `/competition` already
  emits the group objects wholesale, so it rides along.
- Add `POST /protect-scoring-team` mirroring the shipped engine:
  - freeze first (`phase` exists → `protectScoringTeam.drawExists`), then
    `teamNotFound`, then `noLiveMembers`;
  - find the group by `scoringTeamRef`; create it with the derived,
    case-insensitively uniquified `"<team> (team)[ n]"` name;
  - add missing live members, ordered by competitor number; never remove;
  - skip withdrawn members with one advisory each, including
    `subjects: [{ kind: 'competitor', id }]` — and no advisory for a withdrawn
    member already in the group;
  - a no-op returns the same advisories and changes nothing;
  - bare id on success, `{ value, warnings }` when advisories exist;
  - 400 refusals; the envelope uses `warnings`.
- Cases:
  - first press creates the group and adds every live member, sending the exact
    body `{ competitionRef, teamRef }`;
  - a second press after a member joins adds only that member and sends one
    command;
  - a press with nothing missing succeeds, sends one command, shows "Nothing
    to add — every live member is already kept apart.", and changes nothing
    else;
  - a withdrawn member is skipped, the advisory names them (from `subjects`,
    not the engine's `message`), the count excludes them, and the other members
    are still added; two skipped members both render (same code, no
    duplicate-key loss);
  - an all-withdrawn team shows "No live members, so there is no one to keep
    apart."; pressing is refused in the UI's own words, creates no group and
    leaves an existing linked group unchanged; the refusal carries no advisory;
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
  - an advisory with `subjects: null` (or absent) falls back to
    `warning.message` without breaking;
  - the protection panel labels a linked group, aligns its freeze wording, and
    leaves the group's controls usable;
  - each mutation invalidates then re-reads `/competition` and nothing else;
  - the three `protectScoringTeam.*` failure codes are worded in
    `explainCommand` (`teamNotFound`, `noLiveMembers`, `drawExists`), and
    `teamNotFound` arriving as 400 still shows the right words;
  - `DrawPage` still renders draw warnings after the `Advisory` type rename;
  - organisers only (the page's existing gate), and nothing class-specific.

### WI-6 — verify and ship

**Done 2026-10-20.**

- Browser at 375 px, as Pete, against a local engine running this build:
  define Kahu, add Tama and Rangi → press → group exists and both badges read
  "Kept apart"; add Hine → press again → only Hine is added; remove Rangi from
  the linked group, withdraw him, then press → the advisory names him and the
  rest are unaffected (a withdrawn member still in the group is correctly not
  advised — the engine contract below); draw → the Draw review's "Kept apart"
  section reports the result (no UI change needed there); reject the draw →
  the button reopens; remove a member from the team → the reverse-drift line
  appears; the protection panel shows the hint and still lets the group be
  edited.
  - The 375 px pass used headless Chrome with `Emulation.setDeviceMetricsOverride`
    at 375 × 900: `documentElement.scrollWidth === clientWidth === 375` and the
    Scoring teams section measured 343/343. Badges wrap, the state line and
    button stack, and only Mantine's internal switch track reports a
    non-visible 41/38.
- `npm test` (20 files, 348 tests), `npm run lint` and `npm run build` clean.
  `api:check` remains pending engine deployment, as WI-0 records; generating
  from the local engine is byte-identical to `src/api/schema.d.ts`.
- Moved to `completed/`; `tech-debt.md` and `deferred-decisions.md` have no
  entries to reconcile. `ss_protect-scoring-team.md` moves to `completed/`
  with its UI acceptance recorded.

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
- **Pilot groups** — generated types for them may appear when the schema is
  regenerated from the local engine, but the deployed engine does not expose
  them and they are a separate story. Do not build a surface for them here.
- **Any new read.** The link arrives on `/competition`; `/competition-teams` is
  not to be adopted.

## Acceptance

- [x] `npm run api:generate` run against an engine running the shipped command;
      the `DrawWarning` → `Advisory` rename absorbed; no compile fallout.
- [x] One press on a team creates its protection group and adds every live
      member; a later press adds only the members who joined since.
- [x] The state line counts live current team members only. An all-withdrawn
      team says so; pressing is refused and creates no group and changes no
      existing one.
- [x] A press with nothing missing succeeds, says so, and changes nothing.
- [x] Per-member kept-apart state is read from the stored link, not from a
      name; a member added later shows as not kept apart until the next press.
- [x] Withdrawn members are skipped and each advisory is worded by the UI from
      its `subjects[0].id`; the engine's fallback message is used only for a
      defensive payload with no subject. Advisories render on a no-op too, and
      never beside a failed press.
- [x] While any live phase exists the button is disabled with the freeze
      reason and a link to the Draw page, and no command is sent.
- [x] `protectScoringTeam.teamNotFound` (a 400) is explained by code, not
      status.
- [x] The protection panel labels a linked group and leaves it ordinary.
- [x] Tests, lint and build clean; 375 px browser pass as Pete.
- [ ] `api:check` clean once the engine build is deployed (the local engine's
      document already generates this schema byte for byte).
