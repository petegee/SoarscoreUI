# Story — Protection groups (Organise)

**Status:** In progress — built and verified, awaiting review · **Raised:** 2026-10-16 (split out of
`scoring-teams.md`, which keeps the scoring-teams half)

## What

The organiser names sets of competitors a generated draw keeps apart (for
example, clubmates), and manages who is in each set:

- **Define a protection group** (`/define-protection-group`): one name, one
  command. Defining has no phase gate; naming groups before any draw exists is
  the normal sequence.
- **Add / remove members** (`/add-protection-group-member`,
  `/remove-protection-group-member`): one competitor, one group, one command
  (law 5). Competitors may belong to any number of groups; only a duplicate of
  the same group is refused.
- **Freeze with the draw:** membership edits are refused while a live phase
  exists (`addProtectionMember.drawExists`,
  `removeProtectionMember.drawExists`). The setup screen says so and points at
  the Draw page. A rejected draw removes the phase and reopens editing.
- **Review stays where it is:** the Draw review's "Kept apart" section
  (`src/organise/DrawReview.tsx`) already reads `/draw-diagnostics`; this story
  gives it something to show.

Scoring teams and team classification stay in
`scoring-teams.md` — untouched.

## Why it matters

Club and national events routinely need clubmates (or family members sharing
equipment) kept out of the same flight group. Today the organiser has no way
to say so: the draw review reports "no protection groups are set up" and the
generator draws without that input.

## Before starting

- Integrators guide §5, Phase A (draw protection; "reject the draw first, then
  edit, then redraw").
- Engine decides (read-only):
  `Soarscore.Domain/Competitions/Competition.cs` (`DefineProtectionGroup`,
  `AddProtectionGroupMember`, `RemoveProtectionGroupMember`,
  `ProtectionNotFrozen` gate, name uniqueness within a kind only).
- Commands:
  `Soarscore.Application/Commands/Competitions/DefineProtectionGroup.cs`,
  `AddProtectionGroupMember.cs`, `RemoveProtectionGroupMember.cs`.
- **Depends on** `competition-setup.md` (the Organise area, `FieldPanel`,
  roster names).

## Plan

**Engine facts** (verified read-only against the current SoarScore2 tree;
no commit hash — law 1 forbids git commands there — so every fact cites
`path:line` instead):

- **Define has no phase gate.** `DefineProtectionGroup`
  (`Soarscore.Domain/Competitions/Competition.cs:3223`) checks only
  `NameNotBlank` (`defineProtectionGroup.nameBlank`, call at
  `Competition.cs:3225` via the shared helper at `Competition.cs:3401`) and a
  case-insensitive name-taken check scoped to protection groups only
  (`defineProtectionGroup.nameTaken`, `Competition.cs:3227`). The handler
  comment confirms it: "unlike AddProtectionGroupMember this command has no
  phase gate either: defining a named group before any draw exists is the
  normal sequence"
  (`Soarscore.Application/Commands/Competitions/DefineProtectionGroup.cs`).
  Request shape is `{ competitionRef, name }` — no `by`, no `reason`
  (`src/api/schema.d.ts:6304-6307`; `Soarscore.Api/Commands/Commands.cs:57`
  maps `POST /define-protection-group`).
- **Add is gated, then checked in a fixed order.** `AddProtectionGroupMember`
  (`Competition.cs:3289`) evaluates `ProtectionNotFrozen` first
  (`addProtectionMember.drawExists`, call at `Competition.cs:3292`), then
  `ProtectionGroupFound` (`addProtectionMember.groupNotFound`, emitted at
  `Competition.cs:3420`, helper at `Competition.cs:3417`, call at
  `Competition.cs:3293`), then `CompetitorFound`
  (`addProtectionMember.competitorNotFound`, emitted at
  `Competition.cs:3425`, helper at `Competition.cs:3422`, call at
  `Competition.cs:3294`), then `CompetitorNotWithdrawn`
  (`addProtectionMember.competitorWithdrawn`, emitted at
  `Competition.cs:3429`, helper at `Competition.cs:3427`, call at
  `Competition.cs:3295`), then the same-group duplicate
  (`addProtectionMember.duplicateMembership`, `Competition.cs:3298`).
  Multi-group membership is allowed and expected — only a duplicate of
  *this* group is refused. Request shape is `{ competitionRef,
  competitorRef, groupRef }` — no `by`, no `reason`
  (`src/api/schema.d.ts:5949-5953`; `POST /add-protection-group-member`,
  `Commands.cs:60`).
- **Remove can emit only two codes.** `RemoveProtectionGroupMember`
  (`Competition.cs:3311`) checks `ProtectionNotFrozen`
  (`removeProtectionMember.drawExists`, call at `Competition.cs:3314`) and
  then membership existence (`removeProtectionMember.membershipNotFound`,
  `Competition.cs:3318`). It does **not** check group or competitor
  existence, so `removeProtectionMember.groupNotFound`,
  `removeProtectionMember.competitorNotFound` and
  `removeProtectionMember.competitorWithdrawn` do not exist — WI-4 maps codes
  per command for exactly this reason (this corrects the stub's `*`
  shorthand, which would have attached add-only codes to remove). Request
  shape mirrors add (`src/api/schema.d.ts:6927-6931`;
  `POST /remove-protection-group-member`, `Commands.cs:61`).
- **The freeze is "any live phase", not "accepted draw".**
  `ProtectionNotFrozen` (`Competition.cs:3437`, `drawExists` emitted at
  `Competition.cs:3441`) refuses whenever `Phases` is non-empty — drawn *or*
  accepted. A rejected draw's phase is removed (D2), which reopens editing.
  This differs from the field freeze (acceptance) and the capture-policy
  freeze in neighbouring panels: the plan's frozen test must cover a
  merely-drawn phase, not just an accepted one. Integrators guide Phase A
  says the same: "define protection groups **before any draw exists** —
  edits are refused while a live phase exists
  (`addProtectionMember.drawExists`). A rejected draw removes the phase and
  reopens editing"
  (`SoarScore2/src/Soarscore.Api/wwwroot/integrators-guide.html`,
  Phase A "Draw protection" item).
- **Name uniqueness is within a kind only.** Scoring-team and
  protection-group names are checked against their own collections
  (`Competition.cs:3213` vs `Competition.cs:3227`), so a protection group
  may share a name with a scoring team. The UI must never refuse a
  cross-kind coincidence.
- **All three commands are Organiser-only**
  (`Soarscore.Application/Auth/CommandPolicyTable.cs:81-83`). No `by`
  attribution is required by any of the three request shapes, so the panel
  asks for no name (unlike parameter/tapes saves).
- **Reads.** `GET /competition` already carries both halves:
  `protectionGroups` and `protectionGroupMemberships`
  (`src/api/schema.d.ts:6129-6131`). Competitor names come from
  `GET /competition-roster`, which every signed-in caller may read
  (architecture §4). The Draw review's "Kept apart" section already reads
  `competition.protectionGroups` to decide whether to query
  `/draw-diagnostics` (`src/organise/DrawReview.tsx:232`).

- **WI-1, reads and commands** (`src/organise/queries.ts`):
  - **Read choice: `GET /competition` wins; no new read hook.** The setup
    page already reads the full competition record
    (`useCompetitionRecord`, `keys.competition`), which carries
    `protectionGroups` plus the `protectionGroupMemberships` pairs — the
    same join the panel needs, with no second fetch, no new query key and
    no new invalidation target. This converges with `scoring-teams.md` WI-1:
    both panels read the section they need from the record already on the
    page (`protectionGroups` / `scoringTeams`), and neither adds a
    read hook.
  - **Three mutation hooks**, one command each (law 5). Each hook takes
    `competitionId` and builds the `competitionRef` id-object inside
    `mutationFn`, following the `useRejectDraw` template
    (`{ competitionRef: { value: competitionId }, … }`,
    `queries.ts:194-195`) — not the older `useRegisterCompetitor` shape,
    which sends a bare `competitionId` field the protection schemas do not
    have:
    - `useDefineProtectionGroup(competitionId)`: `mutate` takes
      `(name: string)` and sends `Schema<'DefineProtectionGroup'>`
      (`{ competitionRef: { value }, name }`, `schema.d.ts:6304-6307`).
    - `useAddProtectionGroupMember(competitionId)`: `mutate` takes
      `{ competitorRef, groupRef }` (both already id-objects,
      `Schema<'CompetitorId'>` / `Schema<'ProtectionGroupId'>`) and sends
      `Schema<'AddProtectionGroupMember'>`
      (`{ competitionRef: { value }, competitorRef, groupRef }`,
      `schema.d.ts:5949-5953`).
    - `useRemoveProtectionGroupMember(competitionId)`: `mutate` takes
      `{ competitorRef, groupRef }` the same way and sends
      `Schema<'RemoveProtectionGroupMember'>`
      (`{ competitionRef: { value }, competitorRef, groupRef }`,
      `schema.d.ts:6927-6931`).
  - **Invalidation (law 7): each mutation invalidates only
    `keys.competition(competitionId)`.** Membership lives in
    `/competition` alone: the roster is untouched (no names, numbers or
    withdrawn flags change), `/competitions` summaries don't carry
    membership, and `/draw-diagnostics` cannot change through these
    commands (membership is frozen while a phase exists, so whenever an
    add/remove succeeds no diagnostics read is live; define alone never
    alters violations). `/competition` is read per screen, never polled
    (architecture §7).
- **WI-2, the panel** (new `src/organise/ProtectionGroupsPanel.tsx`):
  - **Placement.** The setup page stacks FieldPanel →
    ProtectionGroupsPanel → ScoringTeamsPanel → SetupForm → DrawPanel in
    `CompetitionSetupLoaded` (`src/organise/CompetitionSetupPage.tsx:88-101`),
    with a `Divider` between each panel. Protection is draw input, frozen
    after the draw, so it sits with the field above; teams config is
    standalone. `scoring-teams.md` WI-2 is the mirror and states the same
    order.
  - **Props:** `{ competitionId, competition, roster }` — the record and
    roster the page already holds. No new reads, no route change (the
    organise routes stay lazy-loaded as they are, `src/router.tsx:83-93`).
    The page already gates on `isOrganiser` with `<OrganisersOnly />`
    (`CompetitionSetupPage.tsx:49`), so the panel needs no separate gate —
    but every mutation's `auth.forbidden` refusal is still handled, since
    the engine authorises every call.
  - **Mantine, consistent with `FieldPanel`/`CapturePolicyPanel`:** a
    `Stack gap="md"` headed by `Title order={2} size="h3"`.
    "Protection groups" with a dimmed count line; groups listed by name in
    a `role="list"` stack. Each group block is a name heading plus its
    member rows (number + name, remove pinned right) plus that group's add
    picker. Each member row is a `Group justify="space-between"
    wrap="nowrap"` (`Text size="sm"` with number + name, remove `Button
    size="compact-sm" variant="light" color="red"` with `aria-label`
    naming the person and group); per-action errors as `Text size="xs"
    c="red" role="alert"` through `explainCommandFailure`.
  - **Name resolution** follows the `FieldPanel` pattern
    (`FieldPanel.tsx:26`): a `Map` from `roster.entries`
    (`competitorRef.value` → `name`), with
    `` `Competitor #${competitorNumber}` `` as the fallback. Members render
    as number + name.
  - **Empty states (all three), define form always visible:**
    - no groups defined yet → a dimmed "No protection groups yet." line
      above the define form;
    - a group with zero members → a dimmed "No one in this group yet."
      line inside that group block;
    - an add picker with nothing offerable (everyone entered is already
      in the group or withdrawn) → the picker is replaced by a dimmed
      "Everyone entered is already in this group." note.
    The define form never hides — including while frozen (WI-3) and while
    the list is empty.
  - **Define form:** a `TextInput` for the name plus an `Add group`
    button — one name, one `/define-protection-group` (law 5). Blank names
    are sent, not pre-blocked: the engine's `nameBlank` refusal is the
    explanation, shown in the UI's own words. The input clears on
    successful define.
  - **Add:** a per-group competitor picker over the entered, non-withdrawn
    field (`competition.competitors` filtered on `!withdrawnAt`, minus
    competitors already in that group) — one competitor, one group, one
    `/add-protection-group-member`. Withdrawn competitors are excluded
    from the picker (the engine would refuse `competitorWithdrawn`), and
    already-members of that group are excluded (the engine would refuse
    `duplicateMembership`); membership of *other* groups never excludes,
    since multi-group membership is legal. The picker's labels come from
    the roster map, not from a people search — members must already be
    entered competitors.
  - **Remove:** per-row inline two-step confirmation, following the
    `FieldPanel` withdraw pattern exactly (`FieldPanel.tsx:92-131`):
    `Remove` button → `Yes, remove` (red) + `No` (default), with the
    dimmed question line naming the person and group, and per-mutation
    errors as `Text size="xs" c="red" role="alert"` via
    `explainCommandFailure`. Then one `/remove-protection-group-member`.
    Deliberately not the `Alert role="group"` idiom (`DrawDecision.tsx`):
    that is for page-level irreversible decisions (accept/reject the
    draw), and using it per row would clash with the adjacent per-row
    pattern on the same screen.
  - **Withdrawn after assignment:** a member who withdraws stays listed
    with a `Withdrawn` badge, resolved from
    `competition.competitors[].withdrawnAt` (not from the roster); removal
    is the correction path, offered only while unfrozen (WI-3).
  - **Phone first at 375 px:** single-column stack; the name input and
    picker stretch full width; member rows keep `wrap="nowrap"` with the
    action pinned right exactly like `CompetitorRow`, so nothing
    overflows.
- **WI-3, frozen states** (frozen = any live phase exists,
  `livePhase(competition) !== undefined` from `src/organise/draw.ts:15` —
  deliberately *not* `isAccepted`, since the engine freezes on drawn too):
  - **One `Alert` above the closed add/remove controls** while a phase
    exists, reading "Membership is frozen while a draw exists. Reject the
    draw on the Draw page to edit, then redraw." with a router
    `ButtonLink` to `/competitions/$competitionId/organise/draw` (the
    `DrawPanel` link at `src/organise/DrawPanel.tsx:42` is the template).
    The already-defined groups and their members stay visible — only the
    editing controls close.
  - **Defining stays open under a live phase.** Verified against the
    decide: `DefineProtectionGroup` (`Competition.cs:3223`) makes no
    `ProtectionNotFrozen` call, unlike the two membership decides. The
    plan therefore keeps the new-group form enabled with a note that a
    group defined now only affects the next draw. (If a later engine ever
    gates define, that is an engine gap to record, not a UI gate to add.)
- **WI-4, refusals in plain words** (`src/organise/explainCommand.ts` —
  branch on `error.code`, never on `detail`):
  - `defineProtectionGroup.nameBlank` → "Give the group a name."
  - `defineProtectionGroup.nameTaken` → "There is already a protection
    group with that name. Names are matched without regard to case, but a
    scoring team may share the name."
  - `addProtectionMember.drawExists` /
    `removeProtectionMember.drawExists` → "Membership is frozen while a
    draw exists. Reject the draw first, then edit, then redraw."
  - `addProtectionMember.groupNotFound` → "That group is gone. Look again."
  - `addProtectionMember.competitorNotFound` → "That competitor is no
    longer entered. Look again."
  - `addProtectionMember.competitorWithdrawn` → "They have withdrawn, so
    they cannot be added to a protection group."
  - `addProtectionMember.duplicateMembership` → "They are already in this
    group. A competitor can be in several groups, but not twice in one."
  - `removeProtectionMember.membershipNotFound` → "They are not in this
    group any more. Look again."
  - Shared codes already covered (`auth.forbidden`,
    `eventStore.concurrencyConflict`, `network.unreachable`) are reused,
    not reworded. No `by`/`reason` codes exist for these three commands,
    so none are mapped.
- **WI-5, tests** (new `src/organise/protectionGroups.test.tsx` against
  `src/test/fakeEngine.ts`, in the house style of `draw.test.tsx` /
  `organise.test.tsx`):
  - **New fake-engine behaviour:** protection-group state per competition
    (`protectionGroups` exists at `fakeEngine.ts:166`; add
    `protectionGroupMemberships` pairs alongside it and emit them in the
    `/competition` record next to `protectionGroups` at
    `fakeEngine.ts:895`); the three POST routes with the engine's exact
    request shapes and refusal codes, including the add gate order
    (frozen → group → competitor → withdrawn → duplicate) and remove's
    two-code surface; a `phase` knob (the fake already models a live
    phase) that freezes add/remove but never define; rejection removing
    the phase and reopening editing.
  - **Cases:** define sends `{ competitionRef, name }` and re-queries, and
    the input clears; blank and taken names explained in the UI's own
    words (taken is case-insensitive; a same-named scoring team does not
    collide); all three empty states render with the define form visible;
    add sends `{ competitionRef, competitorRef, groupRef }` and re-queries;
    duplicate explained; withdrawn competitors not offered in the picker;
    a member withdrawn after assignment shows the Withdrawn badge with
    removal as the correction; remove only after the two-step confirm,
    with the exact body; each mutation invalidates then re-reads
    `/competition`; frozen panel (drawn but *unaccepted* phase, plus
    accepted) shows the single Alert with the Draw link, closes
    add/remove, keeps define open, and keeps groups visible; rejecting the
    draw reopens editing; non-organisers see `<OrganisersOnly />`;
    multi-group membership allowed (same competitor added to two groups
    succeeds).
- **WI-6, verify and ship:** in a browser at 375 px, as Pete, against a
  local engine in `mock` mode (CLAUDE.md "Browser checks"): define two
  groups and add members; draw and confirm the review's "Kept apart"
  section stops saying none are set up (`DrawReview.tsx:239-242`) and
  instead reports the diagnostics result — the no-violation note
  (`DrawReview.tsx:249-250`) when no protected pair shares a group;
  confirm add/remove are closed behind the single Alert with the Draw link
  while drawn; reject the draw and confirm editing reopens. Then
  `npm test`, `npm run lint`, `npm run build` (bundle check clean — no new
  route, so the panel rides the existing organise lazy chunk,
  `CompetitionSetupPage` at `src/router.tsx:83-87`, with the start-up
  chunk unchanged), `npm run api:check` clean.

## Out of scope

- Scoring teams, contribution eligibility, `/configure-team-classification`
  (the other half of `scoring-teams.md`).
- Renaming or deleting a group (the engine models neither; a misnamed group is
  left unused).
