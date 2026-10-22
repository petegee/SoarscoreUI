# Story — Scoring teams (Organise)

**Status:** In progress — reviewed and browser-checked 2026-10-23, ready to complete on the owner's sign-off · **Raised:** 2026-10-03 (split from
`competition-setup.md`, where it was optional for v1) · **2026-10-16:** the
protection-groups half split out to `completed/protection-groups.md`
(completed); this file keeps the scoring-teams half.

## What

- **Scoring teams and team classification:**
  - define teams and assign members, one team per competitor;
  - set contribution eligibility;
  - `/configure-team-classification`.
- Protection groups live in `completed/protection-groups.md` (completed).

## Why it matters

Club and national events often run a team classification alongside the
individual one. The Results side already renders team standings
(`src/results/ResultsHome.tsx`); without this story classification stays off
and that UI is unreachable.

## Before starting

- Integrators guide §5, Phase A (draw protection; teams).
- The glossary entries: Scoring Team, Protection Group, Contribution
  Eligibility.

## Plan

**Engine facts** (verified read-only against SoarScore2; no gaps found).
The `Competition.cs` line numbers below were measured when the story was
planned and have drifted: on 2026-10-23 the four team decides sit at about
`Competition.cs:3311-3356`.

- **Commands and routes** (`Soarscore.Api/Commands/Commands.cs:56-62`):
  - `POST /define-scoring-team` `{competitionRef, name}` → the new
    `ScoringTeamId` (the handler mints the id;
    `DefineScoringTeam.cs`).
  - `POST /assign-scoring-team-membership`
    `{competitionRef, competitorRef, teamRef, contributes}` → `CompetitionId`
    (`AssignScoringTeamMembership.cs`).
  - `POST /clear-scoring-team-membership` `{competitionRef, competitorRef}`
    → `CompetitionId` (`ClearScoringTeamMembership.cs`).
  - `POST /configure-team-classification` `{competitionRef, enabled, by}`
    → `CompetitionId` (`ConfigureTeamClassification.cs`).
- **Decides** (`Soarscore.Domain/Competitions/Competition.cs:3209-3282,3335-3345`):
  - `DefineScoringTeam`: `defineScoringTeam.nameBlank`,
    `defineScoringTeam.nameTaken` (case-insensitive,
    `Competition.cs:3211-3213`). Uniqueness is within a
    kind only — a team and a protection group may share a name.
  - `AssignScoringTeamMembership` (`Competition.cs:3246-3254`):
    `assignTeamMembership.teamNotFound`,
    `assignTeamMembership.competitorNotFound`,
    `assignTeamMembership.competitorWithdrawn` (withdrawn is checked before
    existing membership, `Competition.cs:3248`), then
    `assignTeamMembership.competitorAlreadyAssigned` — and only when the
    existing membership names a *different* team. Naming the **same** team
    re-assigns and flips `Contributes` (the fold replaces the record).
  - `ClearScoringTeamMembership`: `clearTeamMembership.membershipNotFound`
    when the competitor holds nothing to clear, whatever team it named
    (`Competition.cs:3273-3277`).
  - `ConfigureTeamClassification`: `configureTeamClassification.byBlank`;
    the method is emitted literally as `"bestThreeScoreSum"`
    (`Competition.cs:3343`; the closed vocabulary,
    `Teams.cs:124-126`). Last-wins; reconfiguration is
    allowed at any time.
  - **No draw gate and no finalisation gate on any of the four decides**
    (verified: no draw/finalise/frozen/phase reference in
    `Competition.cs:3209-3282,3335-3345` outside the protection-member
    decides). Teams stay editable after the draw and after finalisation —
    corrections after finalisation surface as declared-vs-derived
    divergence in Results, by design.
  - **A withdrawn competitor cannot be assigned**
    (`CompetitorNotWithdrawn`, `Competition.cs:3427-3430`). Clearing is the
    explicit correction that takes a withdrawn member out of their team's
    classification (`ClearScoringTeamMembership.cs` handler comment).
  - Only `ConfigureTeamClassification` takes a `By` audit field.
    Define/assign/clear take none — team creation and membership edits are
    immediate, like entering a competitor.
- **Reads: `GET /competition` wins; no second read.** The setup page already
  holds `scoringTeams` (`src/api/schema.d.ts:6128`),
  `scoringTeamMemberships` including `contributes` (`schema.d.ts:6130`)
  and `teamClassification` (`schema.d.ts:6132`). The panel reads them from
  the `competition` prop; the picker's already-teamed exclusion derives
  from `competition.scoringTeamMemberships`. There is no `useTeamRosters`
  hook and no `['competition-teams', …]` key.
  - `GET /competition-team-result` with classification enabled but no
    scores yet returns derived standings with `NoScoreYet` members and zero
    totals, not a refusal — so the Results Teams section appears as soon as
    classification is on. Disabled (or never configured) is derived `null`,
    an early return and a state, never a failure
    (`Soarscore.Application/Queries/Scoring/ScoreTeamStandings.cs:64-70`);
    the `NoScoreYet`-per-member vs zero-totals behaviour itself lives in
    the engine (`TeamClassification.cs` `StateOf`, `:309-313`, with totals
    summed over the empty chosen set).
- **All four commands are Organiser-only** (`CommandPolicyTable.cs:76-79`).
- **Rename/delete of teams is unmodelled** ("no team-removal or rename
  events", `Competition.cs:3205-3206`) — out of scope below, not a blocker.
- `teamClassification.unknownMethod` is a read-side forward-compat guard in
  the classification engine (`TeamClassification.cs:175`); these commands
  never emit it, so it gets no UI wording here. If a future engine ever
  emits an unknown method token, that failure stays engine-side — the panel
  below renders no method-specific UI, so there is nothing to update.

- **WI-1, commands** (`src/organise/queries.ts`):
  - `useDefineScoringTeam(competitionId)`: one `/define-scoring-team`
    (`{competitionRef: {value}, name}`).
  - `useAssignScoringTeamMembership(competitionId)`: one
    `/assign-scoring-team-membership` with the explicit `contributes` flag.
  - `useClearScoringTeamMembership(competitionId)`: one
    `/clear-scoring-team-membership`.
  - `useConfigureTeamClassification(competitionId)`: one
    `/configure-team-classification` (`{competitionRef, enabled, by}`).
  - **Invalidation (law 7): each mutation invalidates only
    `keys.competition(competitionId).** Membership and classification live
    in `/competition` alone: `keys.roster` is untouched (no names, numbers
    or withdrawn flags change), `keys.competitions` summaries don't carry
    teams or classification, and `keys.drawMatrix`/`keys.drawDiagnostics`
    cannot change through these commands (none of them creates a phase).
    The Results `/competition-team-result` key (`resultKeys.teams`) is left
    to its own 20 s / 5 s poll (`src/results/queries.ts:63-73`) — that
    screen is not mounted from here.
- **WI-2, the panel** (new `ScoringTeamsPanel.tsx`, placed on the setup page
  as **FieldPanel → ScoringTeamsPanel → ProtectionGroupsPanel → SetupForm →
  DrawPanel**, with a `Divider` between each in `CompetitionSetupLoaded`
  (`src/organise/CompetitionSetupPage.tsx:88-101`). Teams came first on
  the owner's call (9112a71, 2026-10-20); protection groups follow, ahead of
  the setup form and the draw they feed. `protection-groups.md` WI-2 states
  the same order as the mirror):
  - Props `{ competitionId, competition, roster, personName }` — the record
    and roster the page already holds, plus the attribution name (WI-3).
    Organiser-only via the page's existing `isOrganiser` gate plus
    `access.ts` (show/hide only) and engine-refusal handling (`auth.*` in
    WI-4). No read states are needed: props arrive loaded (no second read,
    per the reads ruling above).
  - Mantine consistent with `FieldPanel`/`CapturePolicyPanel`: `Title
    order={2} size="h3"`, `Stack gap="md"`, `Text size="sm" c="dimmed"`,
    per-row `Group justify="space-between"`, phone-first at 375 px (rows
    wrap; picker and buttons full-width-friendly, no tables).
  - Zero teams defined shows list-empty copy in the `FieldPanel` pattern
    ("No teams defined yet.", beside `FieldPanel.tsx:43`'s "No one is
    entered yet.").
  - Teams listed by name with member numbers and names resolved through
    `/competition-roster` (`nameOf` map, same as `FieldPanel.tsx:26`). Each
    member row shows its eligibility badge (Counting / Not counting, from
    `contributes`) and its withdrawn state where the roster says so.
  - New-team form: name only → one `/define-scoring-team` (law 5). Blank
    names are sent, not pre-blocked: the engine's `nameBlank` refusal is
    the explanation. A name matching a protection group is allowed and
    needs no warning (different vocabularies, engine-enforced).
  - Per-team assign: a competitor picker over the entered, non-withdrawn
    field **minus competitors already holding any scoring-team membership**
    (derived from `competition.scoringTeamMemberships`) — one team per
    competitor is enforced in the UX, with the picker's empty state saying
    so ("Everyone entered is already in a team."). Withdrawn competitors
    are never offered (the engine would refuse
    `assignTeamMembership.competitorWithdrawn`).
  - A member who withdraws *after* assignment stays listed with a Withdrawn
    badge (the engine keeps the membership); the row offers Clear as the
    explicit correction.
  - Clearing is a per-row destructive action, so it uses the `FieldPanel`
    inline two-step (`FieldPanel.tsx:92-131`): Clear → "Yes, clear" red +
    "No" default, with the dimmed question line. (The `Alert role="group"`
    idiom in `DrawDecision.tsx` is for page-level irreversible decisions,
    not per-row clears.) Each mutation's failure renders as per-mutation
    `Text size="xs" c="red" role="alert"` through `explainCommandFailure`
    (`FieldPanel.tsx:127-131` pattern).
  - Moving a competitor between teams is clear-then-assign as two separate,
    confirmed actions (law 5) — never one button sending two commands.
- **WI-3, contribution eligibility UX:**
  - The assign form carries a "Counts toward the team" checkbox, checked by
    default (a new member normally counts; the flag is explicit on the wire
    either way).
  - Flipping an existing member's eligibility is a same-team assign with the
    opposite flag — presented as one clearly-labelled action ("Stop counting
    Tama toward Kahu" / "Count Tama toward Kahu"), so the organiser uses the
    flip path deliberately and can never stumble into
    `competitorAlreadyAssigned`: the different-team assign is simply not
    offered anywhere (the picker in WI-2 excludes assigned competitors, and
    each member row belongs to exactly one team).
  - Classification toggle: an enable switch with the generic label "Team
    classification" — the panel never reads or branches on
    `teamClassification.method` (law 4 stays engine-side; the
    unknown-future-token fallback above applies). The panel owns its own
    `byName` state: it renders "Recorded as {personName}" when a name is
    known, else a Your name input (`w={240}`) with the byBlank validation
    message (`src/results/FinaliseCompetition.tsx:113-130` pattern).
    Saving the toggle sends one `/configure-team-classification`. Disabling
    keeps history (last-wins; the log is the audit trail) and Results falls
    back to its declared-only note (`ResultsHome.tsx:202-206`).
  - Finalise needs no UI change from this story: the engine auto-derives
    `declaredTeamResults` when classification is on
    (`FinaliseCompetition.cs:79-97`), the UI never sends team results, so
    `finalise.teamResultsMissing` is unreachable from this path and the
    existing fallback wording suffices.
- **WI-4, refusals in plain words** (`explainCommand.ts`; branch on `code`,
  never on `detail`):
  - `defineScoringTeam.nameBlank` → "Give the team a name."
  - `defineScoringTeam.nameTaken` → "There is already a scoring team with
    this name."
  - `assignTeamMembership.teamNotFound` → "That team is gone. Look again."
  - `assignTeamMembership.competitorNotFound` → "That competitor is gone.
    Look again."
  - `assignTeamMembership.competitorWithdrawn` → "They have withdrawn, so
    they cannot join a team." (backstop only; the picker never offers them)
  - `assignTeamMembership.competitorAlreadyAssigned` → "They are already in
    another team. Clear that membership first." (backstop only; the UX in
    WI-2/WI-3 never sends it)
  - `clearTeamMembership.membershipNotFound` → "They hold no team membership
    to clear. Look again."
  - `configureTeamClassification.byBlank` → reuse the existing "Give your
    name…" wording (`competition.parameter.byRequired` /
    `configureBackToBackPolicy.byBlank` precedent).
  - Plus the shared `auth.*`, `eventStore.concurrencyConflict` and
    `network.unreachable` wordings already in the file.
- **WI-5, tests** (`src/test/fakeEngine.ts`, new
  `src/organise/scoringTeams.test.tsx` following `organise.test.tsx`):
  - Fake gains team state on `FakeCompetition` (`scoringTeams: [{id, name}]`,
    `scoringTeamMemberships: [{competitorId, teamId, contributes}]`,
    `teamClassification: {enabled, method} | null`), carries the three
    fields on `/competition`, and enforces the engine's refuses (the list
    below is shorthand, not check order — the decide checks withdrawn
    before existing membership, `Competition.cs:3248`): `nameTaken`
    case-insensitive, `competitorAlreadyAssigned` only across teams,
    `competitorWithdrawn`, `membershipNotFound`, `byBlank`.
  - Cases: define sends `{competitionRef, name}` and re-reads; blank names
    sent and explained; withdrawn competitors not offered;
    already-teamed competitors not offered; assign sends the explicit
    `contributes` flag; same-team flip sends one assign with the flipped
    flag; move-teams path is clear then assign as two commands; clear only
    after confirming, with the exact body; a member withdrawn
    post-assignment keeps a Withdrawn-badge row offering Clear;
    classification toggle sends `{competitionRef, enabled, by}` with the
    `byName` fallback; every refusal code explained in the UI's own words;
    each mutation invalidates then re-reads `/competition` and nothing
    else; organisers only; nothing class-specific.
- **WI-6, verify and ship:** in a browser at 375 px, as Pete, against a
  local engine in `mock` mode: define two teams, assign members (one flagged
  not counting), flip one member's eligibility via the same-team action,
  withdraw one assigned member and confirm the Withdrawn-badge row offers
  Clear, clear one membership (confirming first), enable classification
  with By — then open Results and confirm the Teams section appears
  (derived standings with zero totals before scores exist, per
  `ScoreTeamStandings.cs:64-66`). Pre-scores the engine returns an empty
  contributors list with `NoScoreYet` members, so no "Counting:" line renders
  yet — that is the engine's data rendered as it arrives (law 3), not a gap. Then
  `npm test`, `lint`, `build`, `api:check` clean.

## Out of scope

- Protection groups (`completed/protection-groups.md`) — shares only the
  setup-page placement; see WI-2. (No shared hook: each panel reads the
  `competition` prop.)
- Renaming or deleting a team (the engine models neither,
  `Competition.cs:3205-3206`; a misnamed team is left unused, same rule as
  the sibling story's groups).
- Team standings display itself — already built (`ResultsHome.tsx:188-241`,
  `/competition-team-result`); this story only gives it something to show.
  Enabling classification with zero teams defined yields a titled but empty
  Teams table (existing behaviour: the engine permits the empty declaration,
  `Competition.cs:2602-2604`) — expected, no UI change.
- Score arithmetic of any kind (law 3): totals, placings and counting
  members all arrive from engine reads and are rendered as they arrive.

## Verification

- **Tests:** `src/organise/scoringTeams.test.tsx` (67 cases after the review
  below), with `npm run lint`, `npm run build` and `npm test` passing.
- **Browser check, 2026-10-23**, as Pete against the running local engine
  (build of 2026-10-21) and the dev UI, on "EventHisttory1" (11 entered, draw
  accepted; teams stay editable after the draw). Interacted at desktop size,
  checked layout at 375 px:
  - A blank name was refused with "Give the team a name." on the field.
  - Defined "Review Kahu"; added PerTask Pilot 1 and 2 (the picker shows
    competitor numbers); flipped Pilot 1 to Not counting with one assign.
  - Enabled team classification; "Saved: team classification is on."
    appeared, and Results showed the Teams section.
  - At 375 px the team block, member rows, badges, picker and classification
    switch wrap with no sideways scroll.
  - Not done in the browser: withdrawing a member and clearing one. Withdrawal
    can't be undone on the shared local data; both paths are covered by
    tests, including the new withdrawn-row case.
- `api:check` not run here: it rewrites the schema from the deployed engine.
  CI runs it on every push (`engineering-rigour.md` WI-10).

## Review (2026-10-23)

`ui-reviewer` over the story's code (47d7e5a, with adf1537 and 9112a71 in the
same files). No law breaks. Findings and what was done:

- **P1, fixed.** A withdrawn member's row offered "Stop counting" / "Count",
  which the engine always refuses (`CompetitorNotWithdrawn` runs before the
  same-team check). The row now offers only Clear, as WI-2 planned. Tested.
- **P2, fixed.** Each team block said "Membership is frozen while a draw
  exists", but team membership has no draw gate; only keeping apart is
  frozen. It now says "Keeping apart is frozen while a draw exists…", and the
  test checks the picker stays usable.
- **P2, fixed.** Refusals for assign, clear and configure were only tested
  through `explainCommandFailure`. Added screen tests: a clear that lost a
  race (`membershipNotFound`), an assign for someone who withdrew meanwhile
  (`competitorWithdrawn`), and a classification change refused with
  `auth.forbidden`.
- **P3, fixed.** The classification switch now follows the engine until the
  organiser touches it, so another organiser's change shows on refetch; a save
  is confirmed in a `role="status"` line. Tested.
- **P3, fixed.** Each team's picker has its own accessible name ("Competitor
  to add to Kahu") and its options carry the competitor number.
- **P3, fixed.** An empty picker says why: no one entered, everyone
  withdrawn, or everyone already in a team. Tested.
- **P3, fixed.** The team-name refusals and the missing-name prompt now sit on
  their own fields (announced as alerts).
- **P3, fixed.** Advisory lines are keyed by code and subject, not index.
- **P3, fixed.** The WI-2 placement sentence gave the old reason for the old
  order; it now records the owner's change, and the engine line numbers are
  marked as drifted.
- **P3, noted.** Commits a469239 and 9112a71 edited three completed stories
  (`protection-groups.md`, `team-protection-link.md`,
  `ss_protect-scoring-team.md`) to match the new panel order. That is against
  the board rules; it is history now and isn't undone here.
- **P3, not changed.** The `compact-sm` row buttons are below 44 px. That is
  `engineering-rigour.md` WI-1's touch-target item.
