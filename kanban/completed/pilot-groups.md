# Story — Organiser pilot groups: manage them, and use them to build a field (Organise)

**Status:** Complete, built 2026-10-27 · **Raised:** 2026-10-23 (owner asked whether the UI
exposes the engine's pilot groups; the board had no story for it) ·
**Started:** 2026-10-27

## What

The engine shipped pilot groups (`SoarScore2/kanban/completed/pilot-groups.md`):
a named set of registered people one organiser keeps as a private working set —
the short list they pick from when building a competition's field, instead of
searching the whole person register. A group belongs to exactly one organiser,
is visible and usable only by them, and is a creation aid only: the
competition's field records the chosen persons, never which group aided the
pick.

**Today the UI exposes none of it.** The generated client
(`src/api/schema.d.ts`) carries the seven paths (picked up as a side effect of
`team-protection-link.md`), but no UI code calls them, and the board has no
story. This story adds both halves:

**1. Manage my pilot groups** — an organiser-only screen in the Organise
area (they are cross-competition working sets, not per competition):

- list the organiser's groups: `GET /pilot-groups` (owner implicit from the
  token — nothing to spoof, no organiser picker);
- create a group: `POST /create-pilot-group` (name plus optional initial
  members; owner comes from the token, never from the body);
- add a member: `POST /add-pilot-group-member`, picked with the existing
  `PeopleSearch` (which can also register a new person — registering them and
  adding them to the group are two separate commands, law 5);
- remove a member: `POST /remove-pilot-group-member` (inline confirm, like
  withdrawing a competitor on the field panel);
- rename: `POST /rename-pilot-group`;
- delete a group: `POST /delete-pilot-group` (inline confirm; deleting leaves
  the people unaffected).
- open a group's row with `GET /pilot-group` — its members carry display
  names (the summary in `/pilot-groups` carries only ids; the engine joins
  names server-side and nothing else — no contact details reach the UI here).

Refusals the UI must speak plainly (`src/common/explainCommand.ts`):
`pilotGroup.nameTaken` (names are unique per owner — 409),
`pilotGroup.memberAlreadyPresent` (409), `pilotGroup.memberNotFound` (404),
`pilotGroup.unknownPerson`, `pilotGroup.name.blank`, `pilotGroup.notFound`,
`pilotGroup.deleted` / `pilotGroup.alreadyDeleted`, `pilotGroup.ownerMissing`,
and `auth.forbidden` if a stale open group has since left the caller
(`auth.*` must still be handled per the code conventions).

**2. Apply a pilot group to a competition's field** — on the field panel,
alongside `PeopleSearch`:

- the organiser picks one of their groups and sees its members with names;
- **Enter actions one person at a time**, each a single
  `POST /register-competitor` — the existing `EnterButton` row, driven by
  group membership instead of search results. Already-entered people are
  hidden with the same "Already entered." notice (`hiddenIds`).
- The group is never recorded on the competition: only the persons are, via
  the ordinary entry commands. No read, draw, score or capture path changes.
- The panel offers groups only while entries are open (`isFieldFrozen`
  governs both halves, as it does the search today).

## Why it matters

Entering a field today means typing names into the person search for every
pilot, every competition. Regular organisers run the same field week after
week; the pilot-group concept exists in the engine for exactly this, and the
engine side is complete and idle. Without the UI half the organiser's only
short list is their own memory — and the feature is invisible (the engine has
no UI of its own, integrators guide not yet updated either).

## Why it's shaped this way

- **One server, no bulk entry.** The engine deliberately has no
  "register a whole group into a competition" command —
  `SoarScore2/kanban/completed/pilot-groups.md` (Out of scope, :139-143)
  records the reasoning, and `ss_protect-scoring-team.md` (:230-235,
  :349-356) carried it over: `create-pilot-group` creates one thing with its
  parts; entry stays one command per person. Law 5 agrees: no button hides a
  batch of commands. If the owner later wants "enter everyone in this
  group", that is an `ss_` hand-over with a new engine command — not a UI
  loop.
- **Private by construction, per the engine's v1 ownership model.** The list
  is owner-filtered by the token and every mutation checks ownership inside
  the handler (`auth.forbidden`). The UI mirrors that only to gate the
  screen on `isOrganiser` (`src/shell/access.ts`); it needs no owner
  knowledge, and never passes one.
- **Shared groups are out of scope here.** Club-visible groups stay an
  engine backlog decision (`SoarScore2/kanban/backlog/shared-pilot-groups.md`)
  and nothing in this story may assume them ("Private-to-the-owner is the v1
  ownership model, full stop").

## Before starting

- **Cross-check, done at raising (2026-10-23):** the story matches the
  engine's `docs/soaring-domain-glossary.md` (§ Pilot Group) and
  `docs/aggregate-roots.md` §5, and the UI's laws (no batch, settings
  exception not triggered — this is not a settings page). One gap found:
  the engine's `docs/users.md` and NFRs never mention pilot groups, and
  neither does the integrators guide; flagged to the owner — if the owner
  wants the guide updated, that is an `ss_` note, not this story.
- **Read `team-protection-link.md`** (:124-127, :339) for how the
  pilot-group types arrived in `schema.d.ts`, and confirm
  `npm run api:generate` is still current against the engine the team
  develops against (`PilotGroupId` is `{ value?: string }` today — the
  `?? ''` fallbacks apply until `ss_required-id-values.md` lands).
- **Decide the navigation home** with the owner: a route such as
  `organise/pilot-groups` (sibling of `organise/draw`,
  `organise/history`) and an Organise-home link, vs. a section on the
  existing Organise dashboard. Cross-competition says its own route.
- **Decide the field-panel shape** with the owner: group picker as a
  sibling of the person search on the field panel, or a modal looking up
  the group. Either way, entering stays one command per person.
- **Re-check the surface against `SoarScore2/src/Soarscore.Api/Commands/
  Commands.cs:78-82` and `Queries.cs:29-30`** — this plan cites the tree as
  observed on 2026-10-23 (`SoarScore2` `master` `2d09966`); re-verify before
  acting, per the board's rule about drifting facts.
- **PeopleSearch reuse:** `add-pilot-group-member`'s picker is the same
  component the field panel already uses (`PeopleSearch`), with the group's
  members as `hiddenIds` ("Already a member."). The "Register a new person"
  path inside it stays as is, sharing the action buttons — registering a
  person and adding them to the group are separate commands.
- **Delete is safe but confirm first:** deleted groups' streams keep
  history, projected rows vanish (`PilotGroupProjection`), and an open view
  of a deleted group sinks to `pilotGroup.notFound` on refetch — handle a
  stale open screen disappearing.

## Decisions at start (owner, 2026-10-27)

- **Navigation home:** its own route, `organise/pilot-groups`, linked from
  Organise home. Each group opens on `organise/pilot-groups/$pilotGroupId`
  (a phone has no room for every group's members on one screen).
- **Field panel:** a group picker as a sibling of the person search. Choosing
  a group lists its members inline, each with the existing Enter button.
- **End-to-end:** new spec `e2e/pilot-groups.spec.ts`, because privacy is
  the engine's (owner-filtered list, `auth.forbidden` on another organiser's
  group) and the two reads are a new wire shape. It adds a second organiser
  persona to `e2e/appsettings.E2E.json`.

## Verified at start (SoarScore2 tree read 2026-10-27)

- The seven routes are still at `Commands.cs:78-82` and `Queries.cs:29-30`;
  `schema.d.ts` carries them, so no `api:generate` is needed.
- Commands are `OrganiserPolicy`, reads `AuthenticatedPolicy`
  (`CommandPolicyTable.cs:98-102`, `:144-145`).
- Refusal codes: the story's list plus `pilotGroup.members.duplicate`
  (`PilotGroup.cs`, create with a repeated member).
- `rename-pilot-group` has no `nameTaken` pre-read (`RenamePilotGroup.cs`):
  a clash surfaces as `eventStore.uniqueConstraintViolation` from the
  read-model index. Names match case-sensitively.
- `GET /pilot-group` of a deleted group is `pilotGroup.notFound` (404); of
  another organiser's group, `auth.forbidden` (403). The generic
  "Only organisers can do this." is the wrong wording for the second.

## Plan

- **WI-1 Reads and commands.** `queryKeys.pilotGroups` and
  `queryKeys.pilotGroup(id)`, with `reads` entries (`src/common/queries.ts`);
  one mutation hook per command in `src/organise/queries.ts`, each
  re-reading the list and the group it touched (law 7). The fake engine
  serves all seven, owner-filtered, with the engine's refusals.
- **WI-2 Refusals in words.** The `pilotGroup.*` codes in
  `explainCommandFailure`; `explainPilotGroupFailure` wraps it for the two
  that read differently on a group (`auth.forbidden`,
  `eventStore.uniqueConstraintViolation`).
- **WI-3 My pilot groups.** `PilotGroupsPage` at `organise/pilot-groups`:
  the organiser's groups with member counts, each linking to its own page,
  and a create form (name only: `create-pilot-group` with no members; people
  are added one `add-pilot-group-member` at a time). Organise home links to
  it. Organisers only.
- **WI-4 One pilot group.** `PilotGroupPage` at
  `organise/pilot-groups/$pilotGroupId`: members (Remove, inline confirm),
  `PeopleSearch` to add (members hidden, "Already a member."), Rename, and
  Delete (inline confirm, then back to the list). A group gone
  (`notFound`) or not the caller's (`auth.forbidden`) says so with a link
  back.
- **WI-5 Enter from a pilot group.** On the field panel, while entries are
  open and the organiser has groups: a group picker beside the search; the
  chosen group's members not yet entered, each with `EnterButton`
  (one `register-competitor` each, law 5). `EnterButton` takes an id and a
  name, so search results and group members both drive it.
- **WI-6 Tests.** Vitest for each screen and the refusal wordings.
- **WI-7 End-to-end.** `e2e/pilot-groups.spec.ts`: Pete makes a group, adds
  Tama, enters her from the group on a new competition; a second organiser
  sees none of Pete's groups and is refused his group's page.

## As built (2026-10-27)

The plan was built as written, with these changes from the review:

- **`auth.forbidden` has two causes on a command.** The engine's
  `OrganiserPolicy` denies a revoked role with the same code as the
  handler's ownership check. `explainPilotGroupFailure` therefore says "Only
  organisers can do this, and only with their own pilot groups." The group
  page's own read (`AuthenticatedPolicy`) can only mean ownership, so it
  keeps "This pilot group isn't yours". Create has no group yet, so it uses
  `explainCommandFailure`.
- **Copy says "pilot group"**, never bare "group": on the field panel a Group
  is also the competitors who fly together.
- **Name refusals sit on their field** (the TextInput's `error`), so they are
  described by it.
- **The field panel's picker has every state**: a failed `/pilot-groups`
  read says so with Try again, and a chosen group shows "Loading the pilot
  group…" until it arrives.
- **Deleting drops the group's last read** once its page has gone.

Files: `src/organise/PilotGroupsPage.tsx`, `src/organise/PilotGroupPage.tsx`,
`src/organise/FieldPanel.tsx` (`EnterFromPilotGroup`; `EnterButton` now takes
an id and a name), `src/organise/queries.ts`, `src/common/queries.ts`,
`src/common/explainCommand.ts`, `src/router.tsx`, `src/organise/OrganiseHome.tsx`,
`src/test/fakeEngine.ts` (the seven routes, owner-filtered, in the engine's
order of checks), `e2e/pilot-groups.spec.ts`, and a Mere organiser persona in
`e2e/appsettings.E2E.json`. `onAnotherPhone` moved to `e2e/personas.ts` for
both specs.

## Verification (2026-10-27)

- `npm run lint`, `format:check`, `build` and `test` green: 734 tests, 37 of
  them in `src/organise/pilotGroups.test.tsx`, plus an axe check of the
  group page and the field panel's picker, and page titles for both routes.
- `npm run e2e`: 12 of 12 against the real engine, phone and desktop, in
  two full runs. One earlier run failed `competition-day.spec.ts` once on
  the phone project; it is recorded in `tech-debt.md`.
- 375 px: the list, a group with a member, and the field panel's picker
  showing "Everyone in this pilot group is already entered.", against the
  local engine.
- `ui-reviewer`: no law breaks, nothing at P0 or P1. The three P2s and three
  of the four P3s were fixed as above. The fourth, compact Add and Enter
  buttons, needs no change: the coarse-pointer rule in `src/index.css`
  already brings Mantine buttons to 44 px on touch screens.
- `api:check` not needed: `schema.d.ts` did not change.
