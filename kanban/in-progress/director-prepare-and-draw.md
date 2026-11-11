# Story — Prepare as settings pages, and a wide Draw (Organise)

**Status:** In progress · **Raised:** 2026-11-11 (UX review against
`docs/jobs-to-be-done.md`)

## What

The director shell's Prepare and Draw sections, designed for a laptop.

- **Prepare as a settings layout:** a sub-menu on the left, a form on the
  right, replacing the one long Setup page.
  - **Details & settings:** parameters, tapes, capture policy and
    back-to-back, keeping the one-Save settings exception (law 5).
  - **Field:** the competitors as a table, with sorting, inline withdraw,
    and adding people or a pilot group's members (one
    `register-competitor` each).
  - **Teams & protection groups.**
- **The draw panel leaves Setup**; the Draw section is its one home.
- **Draw uses the width:** the matrix and diagnostics side by side, with
  Accept and Reject next to the evidence.

## Why it matters

Serves **O2, O3, O4, O5, O6, O7** (Organiser). The organiser works at a
desk, days before, with time to think. Today Setup is about nine panels on
one scroll, separated by dividers, mixing registering the field with
configuring the rules; its draw panel is only a state line and a link to the
Draw page (`DrawPanel.tsx`), not a duplicate of it.

## Before starting

- **Depends on** `director-shell-run-the-day.md` (the sidebar).
- **Settings exception** (CLAUDE.md law 5; LADR-0001): one Save per settings
  page, one command per changed setting, refusals against their own setting.
  Splitting the page must keep that per page.
- **Pilot groups:** `kanban/deferred-decisions.md` "No 'enter the whole
  pilot group' button" still holds.
- **Draft state.** `CompetitionSetupPage.tsx` holds parameter drafts across
  panels (`paramDrafts`, shared with `DrawPanel`); work out where each draft
  lives once the panels are separate pages.
- **End-to-end:** `e2e/organiser-day.spec.ts` and `e2e/pilot-groups.spec.ts`
  drive setup; decide at start.

## Plan

Prepare becomes a settings section: a sub-menu on the left, the settings form
on the right. Its field and its teams/protection get their own sub-pages, so
registering the field is no longer mixed into configuring the rules. The draw
panel leaves Setup; Draw (`…/organise/draw`) is its one home and uses the
width — the meeting matrix and the protection diagnostics side by side, with
Accept and Reject beside the evidence. The four settings keep the one-Save
settings exception (law 5), now per page.

The route shape this story settles (`…` = `/competitions/$competitionId`):

| URL | Section |
|---|---|
| `…/organise` | Prepare · Details & settings (index) |
| `…/organise/field` | Prepare · Field |
| `…/organise/teams` | Prepare · Teams & protection groups |
| `…/organise/draw` | Draw (path unchanged; the one home) |
| `…/organise/day`, `…/organise/close`, `…/organise/history` | unchanged (`director-shell-run-the-day.md`) |

A Prepare layout route (`id: 'prepare'`, pathless, under `competitionRoute`)
wraps the three sub-pages; `organise/draw`, `organise/day`, `organise/close`
and `organise/history` stay direct children of `competitionRoute`, so Draw
does not carry the Prepare sub-menu.

### Before starting, settled

- **Depends on `director-shell-run-the-day.md`** — settled: that story's
  sidebar (WI-1, WI-3) gives Prepare (`…/organise`), Draw
  (`…/organise/draw`), Run the day, Close and History, and removes
  `OrganiseNav.tsx`/`ORGANISE_PAGES`. This story replaces the Prepare page it
  links to and keeps Draw's path; it can be planned now and started after the
  shell lands. No code here depends on the shell beyond the sidebar's
  Prepare/Draw links, and nothing here re-adds `OrganiseNav`.

- **Settings exception per page** — settled: only **Details & settings** is a
  settings page, so only it has a Save. It keeps the exception exactly as
  today: one Save sends each setting the organiser changed as its own command
  — `/bind-parameter` per parameter and per round value, then
  `/declare-instruments` or `/correct-instrument-declaration`,
  `/configure-capture-policy`, `/configure-back-to-back-policy` — each refusal
  shown against its own setting, and an unchanged setting sends nothing.
  **One exception:** a competition whose capture policy was never set reads as
  "anyone registered" on the panel and counts as changed (`!savedPolicy`), so
  the first Save records that reading even if the organiser touched nothing
  else. Recorded in `tech-debt.md` ("An unset capture policy counts as
  changed on the first Save"); the "unchanged sends nothing" claim holds once
  a policy is saved. **Field** and **Teams & protection groups** are not settings pages: every
  action there is already one immediate command (`/register-competitor`,
  `/withdraw-competitor`; `/define-scoring-team`,
  `/assign-scoring-team-membership`, `/clear-scoring-team-membership`,
  `/configure-team-classification`, `/protect-scoring-team`,
  `/define-protection-group`, `/add-protection-group-member`,
  `/remove-protection-group-member`), so neither page has a Save and none is
  added. Reasoning: law 5's exception is scoped to "a settings page's one
  Save"; splitting the page must not invent a second Save or a batch. This is
  also exactly what the long Setup page already did — the four batched
  settings move to Details & settings, the immediate panels move to their own
  pages.

- **`Save & Draw` goes.** It was the Setup page's shortcut that saved the
  settings and opened the draw. With the draw panel gone and Draw a persistent
  sidebar item whose own form already blocks on unbound setup values
  (`MakeDrawForm`'s "Values still needed"), the button has no home and no job.
  Dropping it is not a law 5 change (navigating is not a command): the
  organiser saves, then chooses Draw. Flagged to the owner.

- **Pilot groups** — settled: unchanged. Field keeps the per-member picker
  (`EnterFromPilotGroup`), entering each member with one `/register-competitor`
  (law 5); `deferred-decisions.md` "No 'enter the whole pilot group' button"
  still holds, and the engine still has no bulk-entry command. The picker is a
  source of people, not a different command — so the field's "add a pilot
  group's members" is **not** `/add-pilot-group-member` (that command belongs
  to the pilot-group screen).

- **Draft state** — settled: parameter drafts (`paramDrafts`, keyed by name and
  by `roundDraftKey`) live **only** on Details & settings, together with the
  tape, capture-policy and back-to-back drafts and the one Save. Nothing else
  reads them: the draw panel that shared `paramDrafts` is gone, and the Draw
  page reads the server's record (law 7). So a value typed but not saved on
  Details & settings is correctly invisible to Draw until saved. The
  PerRound round values stay with the class-values panel
  (`per-round-parameters.md`, in-progress, settled their placement there),
  which is now on Details & settings. **Accepted:** because the drafts live in
  the page, opening Field or Teams unmounts Details & settings and discards
  any unsaved parameter, tape, policy or back-to-back draft. That is the cost
  of separate pages; it is recorded in `tech-debt.md` ("Splitting Setup into
  sub-pages discards unsaved drafts") rather than lifted into the layout,
  which would keep a client copy of unsaved state across pages.

- **End-to-end** — settled (line below): both named specs drive setup against
  the real engine, so both are updated to the new Prepare sub-pages and
  `npm run e2e` runs.

**End-to-end:** extends `e2e/organiser-day.spec.ts` and
`e2e/pilot-groups.spec.ts` to the new Prepare sub-pages — entering the field on
`…/organise/field`, the capture policy on `…/organise`, and reaching the draw
from the sidebar — because both journeys drive setup (competitor registration,
roster names, capture-policy gating, the draw) against the real engine, which
`src/test/fakeEngine.ts` can only imitate. `npm run e2e` runs because those
screens change.

### WI-1 — Prepare routes and the sub-menu layout

- `src/router.tsx`: replace the `competitionOrganiseRoute` leaf (`organise` →
  `CompetitionSetupPage`) with a pathless **Prepare layout** route
  (`id: 'prepare'`, `component: PrepareLayout`) under `competitionRoute`, and
  three lazy children:
  - `organise` (index) → `PrepareDetailsPage`;
  - `organise/field` → `PrepareFieldPage`;
  - `organise/teams` → `PrepareTeamsPage`.
  Keep `competitionDrawRoute` (`organise/draw`), `competitionDayRoute`,
  `competitionCloseRoute` and `competitionHistoryRoute` as they are. Verify
  TanStack Router matches the sibling leaves (`organise/draw`, …) beside the
  layout's children; if the layout must own a `path`, nest `draw`/`day`/
  `close`/`history` under `competitionRoute` as today.
- `src/organise/PrepareLayout.tsx`: gates on `isOrganiser` (`OrganisersOnly`);
  renders a left sub-menu (`nav aria-label="Prepare"`) of the three pages and
  an `<Outlet/>`. At `md`+ the sub-menu sits beside the form; at `base` it
  stacks above it. Links use the router-aware Mantine links
  (`src/shell/links.tsx`) with an active state.
- `src/organise/preparePages.ts`: `PREPARE_PAGES` — `{ to, path, label }` for
  the three, as plain data in the same pattern as
  `src/shell/directorPages.ts` (imported only by the lazy Prepare chunk, so it
  never reaches the first load).
- Tests in `src/organise/prepare.test.tsx`: the three links and the active
  state; a non-organiser sees `OrganisersOnly`.

### WI-2 — Details & settings (`src/organise/PrepareDetailsPage.tsx`)

- Move `CompetitionSetupPage`'s loaded body here: `useCompetitionRecord` +
  `useRoster`, then the four panels — `ParametersPanel`, `TapesPanel`,
  `CapturePolicyPanel`, `BackToBackPanel` — separated by `Divider`s, with the
  one Save.
- The drafts and `runSave` move with them: `paramDrafts` (name- and
  `roundDraftKey`-keyed), `tapeSelection`/`tapeMetric`/`tapeReason`,
  `policyMode`/`listed`, `preventBackToBack`, `byName`, the
  `problems`/`saveErrors` state, and the `Saved.` status. Drop `DrawPanel`,
  `Save & Draw`, `drawBlocked` and the `drafts` prop threaded to the draw.
- `by` attribution unchanged (`personName` else the "Your name" field).
  Refusals stay per setting (`saveErrors.params[name]`, `.tapes`, `.policy`,
  `.backToBack`). Sets its own `usePageTitle('Details & settings')`, with a
  matching heading.
- Delete `src/organise/CompetitionSetupPage.tsx`.
- Tests: move the Save coverage from `organise.test.tsx`/
  `classParameters.test.tsx` to the page; new cases for "an unchanged setting
  sends nothing" and "one Save sends one command per changed setting".

### WI-3 — Field (`src/organise/PrepareFieldPage.tsx`)

- Rework `FieldPanel.tsx` into this page: the competitors as a Mantine `Table`
  — columns **Number**, **Name**, **Status** (entered / withdrawn) and a
  **Withdraw** action column — sortable by number (default) and name through a
  small local `sort` state with `aria-sort` on the headers (no new dependency;
  Mantine has no sortable table). The table scrolls inside a
  `Table.ScrollContainer` (min 480 px) so the page itself never scrolls
  sideways at 375 px.
- Inline **Withdraw** keeps the `InlineConfirmRow` pattern and its one
  `/withdraw-competitor` (unchanged). Keep the "N entered, M withdrawn"
  summary and the "Entries are closed" notice when `isFieldFrozen`;
  withdrawing stays open.
- Add affordances below, unchanged in what they send: `PeopleSearch` ("Enter
  someone", already-entered hidden) and `EnterFromPilotGroup` — one
  `/register-competitor` per person, `/register-person` for someone new (its
  own action, law 5). No page Save.
- Delete `src/organise/FieldPanel.tsx`; `src/organise/field.ts` stays. Sets its
  own `usePageTitle('Field')`, with a matching heading.
- Tests in `src/organise/field.test.tsx`: the table renders by number and
  sorts by name; withdraw sends one `/withdraw-competitor` after confirming;
  entering by search and by pilot group each send one `/register-competitor`;
  frozen closes adding but not withdrawing; a non-organiser is refused.
  `organise.test.tsx`'s "the competition's field" suite **moves here** (it
  rendered at `…/organise` and queried the old list; at `…/organise/field` it
  queries the table). The pilot-group picker's own coverage stays in
  `pilotGroups.test.tsx`, which now drives this page.

### WI-4 — Teams & protection groups (`src/organise/PrepareTeamsPage.tsx`)

- Render `ScoringTeamsPanel` and `ProtectionGroupsPanel` unchanged (each action
  one command; the classification switch keeps its own one-command save). No
  page Save.
- Sets its own `usePageTitle('Teams & protection groups')`, with a matching
  heading.
- Tests: keep `scoringTeams.test.tsx` and `protectionGroups.test.tsx`; add the
  page composition to `prepare.test.tsx`.

### WI-5 — The draw panel leaves Setup; Draw uses the width

- Delete `src/organise/DrawPanel.tsx`. The Draw page's `MakeDrawForm` already
  names unbound setup values, so nothing is lost.
- `src/organise/DrawPage.tsx`: at `md`+ a two-pane layout — the **evidence**
  (`DrawReview`) and a **decision** rail (`DrawWarnings` + `DrawDecision`,
  sticky) beside it; at `base` a single column with the decision after the
  warnings and the evidence below, every action reachable. Keep the header
  badge.
- `src/organise/DrawReview.tsx`: put **Fairness** (the meeting matrix) and
  **Kept apart** (the diagnostics) side by side in a
  `SimpleGrid cols={{ base: 1, md: 2 }}`, with **Groups** full width below.
- `src/organise/MakeDrawForm.tsx`: reword the back-to-back note's link from
  "Change this under Setup" to "Change this under Details & settings", the
  page's new title (the link target `…/organise` is unchanged).
- No command changes: `DrawDecision` keeps one `/accept-draw` and one
  `/reject-draw` (law 5).
- Tests in `src/organise/draw.test.tsx`: the decision sits beside the evidence
  and the matrix and diagnostics share a row at width; the commands and bodies
  are unchanged.

### WI-6 — Tests (Vitest)

- New `src/organise/prepare.test.tsx`: the sub-menu and the three pages'
  composition; the Details & settings Save (one command per changed setting,
  refusals against their setting, unchanged sends nothing); the Prepare
  sub-menu's active state and the non-organiser refusal (so
  `navigation.test.tsx`'s sidebar tests are left unchanged).
- New `src/organise/field.test.tsx` (WI-3); the `organise.test.tsx` "the
  competition's field" suite moves into it, retargeted at the table.
- Adjust `organise.test.tsx` (creating a competition lands on Prepare ·
  Details & settings; the field suite removed), `classParameters.test.tsx` and
  the per-round coverage (the panel now on Details & settings; the `DrawPanel`
  warning-text assertions drop with the panel, the `Save & Draw` test drops),
  `pilotGroups.test.tsx` (the field picker now on `…/organise/field`),
  `scoringTeams.test.tsx` and `protectionGroups.test.tsx` (their pages now at
  `…/organise/teams`), `src/test/a11y.test.tsx` (the pilot-group picker's page),
  and `draw.test.tsx` (the layout; **remove** the "the draw on the setup page"
  suite — it tested `DrawPanel`'s links and `Save & Draw`, both deleted by
  WI-5 — don't adjust it; keep its organisers-only check under a renamed
  describe).
- `src/test/fakeEngine.ts`: no new wire shapes; reuse what the setup, field,
  teams and draw tests already set up.

### WI-7 — End-to-end

- `e2e/organiser-day.spec.ts`: after creating the competition, enter the two
  competitors on `…/organise/field`, set the capture policy on `…/organise`
  (Details & settings), then reach the draw from the sidebar
  (`…/organise/draw`) rather than a "Make the draw" link. Keep every
  engine-computed assertion (the chase list, the penalty and annulled entry
  changing the standings, annul and reopen).
- `e2e/pilot-groups.spec.ts`: drive the "Enter from a pilot group" picker on
  `…/organise/field`.
- Both specs already run under the `phone` and `desktop` projects, so the wide
  Draw and the stacked Prepare are both exercised.

### WI-8 — Inventories, docs and the owner

- **tech-debt.md:** reword "Setup Save leaves focus on the button after a
  refusal" to the Details & settings page (`PrepareDetailsPage.tsx`); add
  `[ ] The field table forgets its sort.` — the sort is component state, so
  leaving and returning starts by number again (the competitions page's filter
  entry is the same shape); add `[ ] An unset capture policy counts as changed
  on the first Save.` and `[ ] Splitting Setup into sub-pages discards unsaved
  drafts.` (both accepted from this story's review); re-point the file
  references to the deleted `CompetitionSetupPage.tsx` in the two discharged
  entries.
- **Reference sweep:** the deleted `CompetitionSetupPage.tsx`, `FieldPanel.tsx`
  and `DrawPanel.tsx` leave no live reference: `src/organise/queries.ts` (the
  tapes comment), `tech-debt.md` and
  `per-round-parameters.md` (the `runSave` path) are all re-pointed at
  `PrepareDetailsPage.tsx`.
- **deferred-decisions.md:** none new. "No 'enter the whole pilot group'
  button" still holds and is not disturbed.
- **New `backlog/` stub:** none. The sub-pages are this story;
  `per-round-parameters.md` (in-progress) keeps the round values on the
  class-values panel it settled, now on Details & settings.
- **`ss_` story:** none. Every read and command exists (`/competition`,
  `/competition-roster`, `/people`, the setup, field, team and protection
  commands, the draw reads and commands).
- **Owner:** approve the `docs/architecture.md` §4 update (the Prepare
  sub-pages, the draw page's two-pane layout); confirm the route shape and
  labels; confirm dropping `Save & Draw`; confirm the Field add-affordances
  mean the existing person search and per-member pilot-group picker (one
  `/register-competitor` each), not `/add-pilot-group-member`.

### WI-9 — Verify and ship

- `npm run lint`, `npm run format:check`, `npm run build`, `npm test`.
- `npm run api:check`: no engine change, so it must pass unchanged.
- The viewport checks (`persona-viewports.md`): Details & settings, Field,
  Teams & protection groups and Draw at about 1280 px, and at 375 px (no
  sideways scroll, every action reachable, the sub-menu stacks, the Draw
  decision and evidence both reachable), against the local engine as Pete.
- `npm run e2e` (the two updated specs).
- `ui-reviewer` over the diff; fix or record each finding.
- Move to `in-progress/` with the status header when code starts.

## Verification (as built)

- **Green 2026-11-12:** `npm run lint`, `npm run format:check`,
  `npm run build` (first-load JavaScript 260.6 kB gzipped, budget 285 kB) and
  `npm test` (60 files, 881 tests). `npm run api:check` unchanged (no engine
  change).
- **End-to-end:** `npm run e2e` — 14 tests passed (the `phone` and `desktop`
  projects). `e2e/competition-day.spec.ts` was updated too, though the plan
  named only `organiser-day` and `pilot-groups`: it also drives setup.
- **Viewport checks:** the organiser-day journey now asserts no sideways page
  scroll on Prepare · Field, Prepare · Teams & protection groups, Prepare ·
  Details & settings and the Draw page, under both the 375 px `phone` project
  and the ~1280 px `desktop` project, against the local engine as Pete. The
  field table scrolls inside its own `Table.ScrollContainer` (min 480 px) at
  375 px, so the page itself never scrolls sideways; the Draw decision rail and
  the evidence are both reachable at 375 px (the phone project asserts the
  Accept control and the group list). The sub-menu stacks above the page below
  `md` and sits beside it at `md`+.
- **Review findings:** all resolved — the field suite moved to
  `field.test.tsx`; the draw setup-page suite removed; the back-to-back note
  reworded; the `organisePages.ts` reference replaced with the
  `directorPages.ts` pattern; each Prepare page sets its own title; the
  `policyDirty`/unset-policy and draft-discard cases recorded in
  `tech-debt.md`; the deleted files' references swept. The `docs/architecture.md`
  §4 update is left for the owner.
