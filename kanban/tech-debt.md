# Tech debt

Residual technical debt identified or intentionally deferred while implementing
a story. See `CLAUDE.md`, "House-keeping".

- [x] Third-party GitHub Actions are not pinned.
  - `superfly/flyctl-actions/setup-flyctl@master` tracks a moving branch, and
    `actions/checkout@v4` / `actions/setup-node@v4` track a major version.
    Both mirror the NdcScore workflow.
  - Pin to a release tag or commit SHA when the workflow next changes
    (`walking-skeleton.md` WI-3).
  - **Discharged 2026-10-02** (`sign-in-and-identity.md`). Every action is
    pinned to a commit SHA, with its version in a comment:
    - `actions/checkout` v7.0.1;
    - `actions/setup-node` v7.0.0;
    - `setup-flyctl` at a `master` commit. Its latest release, 1.5, still
      runs on the node20 runtime GitHub is retiring.

    Bump them deliberately.
- [ ] The bundle is large for phones.
  - **Sizes** (2026-10-03, after `app-shell-and-navigation.md`): JavaScript
    767 kB (233 kB gzipped) and CSS 234 kB (34 kB gzipped).
  - **By source map:** `@auth0/auth0-react` with its bundled SPA SDK is
    224 kB, `react-dom` 203 kB, `@mantine/core` 126 kB, TanStack Router 63 kB
    and Query 30 kB. The app's own code is 18 kB.
  - **Acceptable for now.** It's a first load, after which hashed assets are
    cached for good. Vite's ">500 kB chunk" warning stays on as the reminder.
  - **Options, roughly by payoff:**
    - lazy routes for each area as it grows (split area code out of the
      start-up chunk). Started by `competition-setup.md`: the organiser's
      screens load on first use, which keeps about 66 kB (22 kB gzipped) out of the
      start-up chunk. `draw-review.md` added its page the same way (47 kB,
      17 kB gzipped), leaving the start-up chunk at 770 kB. `score-capture.md`
      added the Score pages the same way (the pilot page 18.5 kB); Rolldown
      now splits start-up into a 662 kB entry and a 110 kB shared chunk,
      772 kB together. `results-and-standings.md` made Results lazy too
      (about 11 kB), so the start-up chunk stayed at 663 kB;
    - Mantine's per-component CSS instead of `styles.css`;
    - a smaller OIDC client in place of the Auth0 SDK. That changes LADR-0001,
      so it needs the owner.
  - **Guarded 2026-10-26** (`engineering-rigour.md` WI-11): the build now
    fails when first-load JavaScript passes 285 kB gzipped
    (`scripts/check-bundle.mjs` `BUDGET_KB`; 257 kB at the time). Vite's
    ">500 kB chunk" warning is no longer the only reminder.
  - First raised by `sign-in-and-identity.md` at 498 kB.
- [ ] The generated ID types have an optional `value`.
  - The engine's OpenAPI document doesn't mark `value` as required on its id
    schemas (`CompetitionId`, `PersonId`, …), so `src/api/schema.d.ts` gives
    `{ value?: string }`. The UI falls back (`competition.id.value ?? ''`)
    where an id must be a string.
  - The engine always sends `value`. If the fallbacks spread, raise an `ss_`
    story asking the engine to mark id `value` as required
    (`app-shell-and-navigation.md`).
  - **Raised 2026-10-23** as `ss_required-id-values.md`, at 46 fallbacks
    outside tests (`engineering-rigour.md` WI-3). Once it lands, regenerate
    the types and drop the fallbacks.
- [x] The Score area hasn't been checked in a browser.
  - `score-capture.md` was verified by tests and by driving its capture code
    against the local engine, but its screens weren't opened at 375 px: the
    session couldn't sign the dev UI in.
  - Check: choose a task-round and pilot, save, see the result, reload with a
    draft, correct a value, as Pete and as Tama, with the console clean.
  - **Checked as Pete 2026-10-03** (`recorded-values-on-capture.md`,
    "Browser check"): all of the above at 375 px against the local engine.
  - **Checked as Tama 2026-10-04**: capture, correction and the capture-policy
    refusal (same story, "Browser check"). Discharged.
- [x] Engine scores are shown with every digit.
  - `src/score/EntryOutcome.tsx` renders `rawScore` as it arrives, so a pilot
    sees `979.1873141724479`. Rounding for display isn't score arithmetic,
    but the engine declares no display precision and the UI mustn't pick a
    class-specific one (law 4).
  - Settle before `results-and-standings.md`, which renders many more: a
    UI-wide display rule, or an `ss_` story asking the engine for one.
  - **Discharged 2026-10-04** (`results-and-standings.md` D1, owner's
    choice): a UI-wide display rule, `src/shell/formatScore.ts`, at most 2
    decimals and never padded, used by Results and `EntryOutcome.tsx`
    (`docs/architecture.md` §8, "Showing scores").
- [x] A replayed capture is adopted on this device's word.
  - `captureMeasurement.alreadyCaptured` is adopted as done when this device
    sent the same value before (`src/score/capture.ts` `saveFlights`). The
    engine can't yet say what it stored, so a different value another device
    captured between a lost send and its retry would be taken as ours.
  - Discharged by `recorded-values-on-capture.md` (engine side landed, `ss_entry-measurements-read.md`): compare with the
    stored value instead.
  - **Discharged 2026-10-03** (`recorded-values-on-capture.md`):
    `saveFlights` reads `/entry` on `alreadyCaptured` and adopts only when the
    stored value matches (kind, number/flag, instrument) or the journal shows
    this phone sent it (covers engine rounding); otherwise the stored value is
    reported with its correction history and a way to correct it.
- [ ] One recording read per task-round on the Score list.
  - `src/score/ScoreHome.tsx` polls `/task-round-recording` for every
    task-round every 30 s (8 rounds: 8 reads of about 7.5 kB). Fine at club
    scale; a competition-wide recording read in the engine would make it one.
  - Results' Rounds list (`src/results/ResultsHome.tsx`) does the same every
    20 s, and every 5 s on a big screen: 8 reads every 5 s for one screen
    (`results-and-standings.md`).
  - Waits on `ss_competition-recording-read.md` (raised 2026-10-27). The
    organiser's Run the day board (`director-shell-run-the-day.md` WI-6, the
    former day board) polls the master list every 30 s
    (`src/organise/RunDayPage.tsx`) and the selected task-round's detail every
    30 s too (`src/organise/TaskRoundDetail.tsx`), and so does the
    competitor's own entries list (`competitor-shell.md` WI-6, built
    2026-11-11: `src/score/EnterPage.tsx`) and the own-entry form
    (`competitor-refinements.md` WI-3, built 2026-11-12:
    `src/score/OwnEntryPage.tsx`, which reads every drawn task-round to aim
    "Next entry" — arriving from the list warms the cache, a cold deep-link
    reads them all).
- [x] One `/entry` read per pilot on the Score task-round page.
  - `src/score/TaskRoundPage.tsx` (`useEntryViews`) reads `/entries`, then
    `/entry` for every entry, all polled every 15 s: about 80 reads a minute
    per phone for 20 pilots. Fine at club scale; fix it before a large event.
  - Waits on a batched read in the engine: `ss_batched-entry-read.md`.
  - **Done 2026-10-27** (`ss_batched-entry-read.md`): one
    `/task-round-entries` read per poll; the detailed results view uses it
    per task-round too.
- [x] Results' refusal notice sends organisers to Organise, not to the fix.
  - A score read refused by design (`score.reflightRequiresRuling` and the
    rest) tells an organiser what to do and links to the competition's
    Organise page (`src/results/RefusalNotice.tsx`). The screens that record
    rulings, annul entries and re-record penalties don't exist yet.
  - Re-point the link at each fix when `organiser-day-board.md` builds it
    (`results-and-standings.md` D5).
  - **Discharged 2026-10-27** (`organiser-day-board.md` WI-7): each
    refusal names where it's fixed (`ScoreRefusal.fixAt`). An unanchored
    penalty links to the day board, and an entry the engine can't score
    links to Score. The reflight refusals stay below.
- [x] Results' reflight refusals still send organisers to Organise.
  - `score.reflightRequiresRuling` and the two `reflightDestination*`
    refusals link to Organise setup (`src/results/refusals.ts`), because
    nothing records a reflight ruling or corrects a make-up entry yet.
  - Point them at the screens `reflights.md` builds.
  - **Discharged 2026-11-03** (`reflights.md` WI-6): the ruling refusal
    names the day board, and the two make-up refusals name the pilot's page.
- [ ] The rulings drop focus and don't announce what changed.
  - After annulling or reopening a task-round, recording a competition
    penalty, annulling an entry or settling a tie, the confirm panel
    unmounts with focus inside it, so focus falls to the page. The new
    state (badge, list item, annulled alert, the tie gone) shows but isn't
    announced (`src/organise/TaskRoundDetail.tsx` /
    `src/organise/TaskRoundRulings.tsx`, `src/organise/EntryRulings.tsx`,
    `src/organise/TieBreakOutcomes.tsx`; ui-review U4,
    `organiser-day-board.md` review). Only an entry penalty says what it
    recorded, in a status line.
  - Return focus to the button that asked, and announce each outcome in a
    live region.
- [ ] The rulings' missing-input messages sit apart from their fields.
  - "Say why…", "Choose the pilot…" and "Give each pilot a place" show as
    an alert under the panel, not as the Reason, Pilot or place field's
    `error` (ui-review U3, `organiser-day-board.md` review). The panels moved
    with `director-shell-run-the-day.md` WI-8/WI-9: the task-round and entry
    rulings are in `src/organise/`, the ties' in `src/organise/TieBreakOutcomes.tsx`.
- [ ] Run the day's "Open Run the day" link for an entry it can't score stops
  at the Run-the-day task-round list.
  - `score.reflightShapeUnsupported` says to open the pilot's page in the
    task-round, but the engine's refusal names them only in `detail`, so
    the link goes to the task-round list, not the specific detail
    (`src/common/RefusalNotice.tsx`).
    A structured pilot and task-round on the refusal would let it link
    straight there (`organiser-day-board.md` WI-7).
- [ ] Results' "Ties to settle" hasn't had its 375 px check against an engine.
  - Neither the local engine's data nor the e2e journey has a pending tie,
    so it's checked only in Vitest (`organiser-day-board.md` WI-8). It moved
    to Close (`src/organise/TieBreakOutcomes.tsx`,
    `director-shell-run-the-day.md` WI-9); check it the first time a
    competition has one.
- [ ] Entry penalties aren't shown on the pilot's Score page.
  - The Entry rulings section records a penalty against an entry
    (`src/organise/EntryRulings.tsx`), but `/entry` and `/task-round-entries`
    carry no penalties. `/competition-penalties` does (placed by competitor and
    task-round since `ss_penalty-placement-read.md`; the detailed results read
    it through `placePenalties` in `src/results/penalties.ts`). An organiser
    can't see there what's already been recorded, so could record it twice.
  - Read that list there too (`organiser-day-board.md`).
- [ ] The Score area knows the metric named `flightTime` (law 4).
  - The UI treats a metric named `flightTime` as a duration, typed as
    minutes and seconds and shown as M:SS (`readsAsDuration` and
    `formatConsumed` in `src/common/metricDisplay.ts`, `isFlightTime` in
    `src/score/typed.ts`). That's a name a class declares, so it
    bends law 4: a class whose duration metric has another name gets plain
    seconds.
  - The lint rule `laws/no-class-specific-logic` (`eslint.config.js`) flags
    it. The three lines carry an `eslint-disable-next-line` pointing here.
  - The fix is a duration hint the engine declares on the metric definition,
    which needs an `ss_` story. Once it lands, read the hint and drop the
    disables.
  - **Raised 2026-10-23** as `ss_metric-duration-hint.md`
    (`engineering-rigour.md` WI-7).
- [ ] The agent hooks have three known limits
  (`engineering-rigour.md` WI-7).
  - **A hook fails open** if `node` can't start, because Claude Code here is
    2.1.278. From 2.1.295, set `onFailure: "block"` on each hook in
    `.claude/settings.json` (check the field name in the hooks docs then).
  - **The shell guard is a best-effort parser**
    (`.claude/hooks/guard-soarscore2.mjs`). It misses recursive commands on a
    parent folder, such as `rm -rf ~/Source`.
  - **The reviewer's own Bash hook** (`.claude/agents/ui-reviewer.md`) doesn't
    run in `-p` mode or without workspace trust, so a headless reviewer is
    read-only by instruction only.
- [ ] The draw form finds the offending per-task size by parsing `detail`.
  - `offendingGroupField` (`src/organise/draw.ts`) reads the task code out of
    the engine's human-readable refusal `detail` (`… ('A'): …`) to mark the
    right per-task input. If the engine rewords the message, the marking
    silently stops; the alert still shows. That bends "branch on
    `ApiError.code`, never on `detail`".
  - The fix is a structured subject on the refusal (the task-round or task
    code), which needs an `ss_` story. Found by the `ui-reviewer` pass on
    `draw-group-size.md` (2026-10-23).
- [ ] The competitions page forgets its filters and page.
  - Filters and page are component state (`src/competitions/CompetitionsPage.tsx`),
    so opening a competition from page 2 of a filtered list and coming back
    starts again from nothing. On a phone that means setting them all again.
    The switches above the filters (`my-competitions-by-default.md`) are
    forgotten the same way.
    Router search params would keep them, and the URL in `src/router.tsx`.
  - Smaller polish on the same page, from the same review:
    - changing page leaves focus and scroll at the pagination, below the new
      cards; move focus or scroll to the list;
    - ~~the "Competitions I organise" switch shows for people who organise
      nothing~~ (now organisers only, `my-competitions-by-default.md`,
      2026-12-27);
    - an organiser with no competitions is told creating one "is on its
      way", but `/organise/new-competition` exists.
  - Found by the `ui-reviewer` pass on
    `competitions-paging-and-filtering.md` (2026-10-23).
- [x] The setup page's one Save sends several commands (law 5).
  - Since `e15ae67` (2026-10-07), Save on the settings page
    (`src/organise/PrepareDetailsPage.tsx`, `runSave`; the page moved from
    `CompetitionSetupPage.tsx` by `director-prepare-and-draw.md` WI-2) sends
    one command per changed setting: `/bind-parameter` for each value, then
    `/declare-instruments` or `/correct-instrument-declaration`,
    `/configure-capture-policy` and `/configure-back-to-back-policy`.
  - Stories since have called this "one command per changed setting (law
    5)", but law 5 and LADR-0001 say a batch of commands never hides behind
    one button, and no LADR or `deferred-decisions.md` entry records an
    exception.
  - **Owner to decide:** amend law 5 and LADR-0001 to allow a page-level
    Save of independent drafts (a `docs/` edit), or go back to a save per
    setting. Found as a P0 by the `ui-reviewer` pass on
    `class-parameters-and-instruments.md` (2026-10-23), and left
    for the owner because the design is the page's, not that story's.
  - **Discharged 2026-10-23** (owner): law 5 gained a settings exception
    (CLAUDE.md law 5, LADR-0001 "A task-based UI over intent commands").
    One Save may send each changed setting as its own command; the page
    already conforms.
- [x] Landing tapes lock at draw acceptance; the engine doesn't.
  - `TapesPanel.tsx` and `PrepareDetailsPage.tsx` (`tapeDirty`) stop tape
    changes once the latest phase's draw is accepted (added in `4a38228`).
    SoarScore2's `DeclareInstruments` and `CorrectInstrumentDeclaration`
    (`src/Soarscore.Domain/Competitions/Competition.cs`, read 2026-10-23)
    have no draw gate: a correction with a reason is the engine's path for a
    tape found wrong mid-event, and it re-scores from the raw record. So a
    club can't fix a wrong tape after the draw, nor declare one if none was
    picked. The test "locks the tapes once the draw is accepted" holds the
    current behaviour.
  - The same setup-page gates (tapes, capture policy, hiding Save & Draw)
    read only the latest phase, where the engine's parameter freeze asks
    whether any phase has an accepted draw.
  - **Owner to decide:** keep the repick-with-reason after the draw (law 6
    by analogy, law 7), or record the lock as a deliberate choice in
    `deferred-decisions.md`. Found as a P1 by the `ui-reviewer` pass on
    `class-parameters-and-instruments.md` (2026-10-23).
  - **Discharged 2026-10-23** (owner decided 2026-10-23: allow repick with
    reason). The tapes panel no longer locks after the draw, so the UI
    gates tapes only as the engine does: a first set is a declaration, a
    change needs a reason. Tested in
    `src/organise/classParameters.test.tsx`
    (`class-parameters-and-instruments.md`). The other
    setup-page gates that read only the latest phase (capture policy,
    hiding Save & Draw) are untouched by this.
- [ ] Tape readings on the scorer's form have no tests and no browser check.
  - `4a38228` (2026-10-08) made capture and amend read a declared tape: the
    metric offers the tape's readings (`MetricInput` in
    `src/score/CaptureForm.tsx`), and `/capture-measurement` and
    `/amend-measurement` carry `instrument` (`saveFlights` in
    `src/score/capture.ts`, `AmendForm.tsx`). `readingNotOnScale` has plain
    words (`explainCapture.ts`) and the fake refuses off-tape readings.
  - No test declares instruments on the Score side, and no 375 px check has
    covered it. `class-parameters-and-instruments.md` had deferred this
    field; it was built outside that story.
  - Add tests (readings offered, `instrument` in the bodies, the refusal in
    plain words) and a phone check with a tape declared.
- [ ] Details & settings Save leaves focus on the button after a refusal.
  - When a Save is refused, the alerts appear by their fields but focus
    stays on Save (`src/organise/PrepareDetailsPage.tsx`; the page moved from
    `CompetitionSetupPage.tsx` by `director-prepare-and-draw.md` WI-2); on a
    phone the refusal can be off screen. Move focus to the first alert. Found
    by the `ui-reviewer` pass on `class-parameters-and-instruments.md`
    (2026-10-23).
- [ ] The field table forgets its sort.
  - The sort is component state (`src/organise/PrepareFieldPage.tsx`), so
    leaving the field page and returning starts by number again. The
    competitions page's filter entry is the same shape
    (`director-prepare-and-draw.md` WI-3, WI-8).
- [x] An unset capture policy counted as changed on the first Save.
  - Fixed 2026-11-12 (`director-prepare-and-draw.md` WI-2 review): the Details
    & settings panel now starts on the engine's real unset reading,
    "Organisers only" (`Competition.cs`), and `policyDirty` no longer includes
    `!savedPolicy`, so an untouched policy sends nothing.
- [ ] Re-picking the tape already in force counts as changed.
  - On Details & settings, `tapeDirty` is true whenever a tape is selected
    (`src/organise/PrepareDetailsPage.tsx`), so re-selecting the declared tape
    makes Save send `/correct-instrument-declaration` (with a reason) though
    nothing changed. Pre-existing, moved from `CompetitionSetupPage`
    (`director-prepare-and-draw.md` WI-2 review).
- [ ] Splitting Setup into separate pages discards unsaved drafts.
  - Leaving Details & settings for Field or Teams unmounts the page, so
    unsaved parameter, tape, capture-policy and back-to-back drafts are lost.
    Accepted by `director-prepare-and-draw.md` WI-2 (the panels are separate
    pages now). `organiser-single-menu.md` WI-2 added a next-step link under
    Save, with a line warning of unsaved changes, and removed the Prepare
    layout; the alternative is now holding the drafts above the routes, a
    client copy of unsaved state across pages. Revisit if organisers lose
    work in practice.
- [x] Class-parameter test fixtures cast with `as never`.
  - `src/organise/classParameters.test.tsx` and the fake's
    `bindParameter`, `declareInstruments` and `correctInstruments`
    (`src/test/fakeEngine.ts`) cast parameters, bindings and instruments
    with `as never` instead of typing them from `schema.d.ts`, so a schema
    change won't show in them. Same review.
  - Discharged by `engineering-rigour.md` WI-6 (2026-10-23): the fake's
    records and answers are typed from `schema.d.ts`, and the casts are gone.
- [ ] The inline confirm step drops focus.
  - Pressing an action that asks first unmounts it, and No or a success
    unmounts Yes and No, so focus falls to `<body>` on every confirm step
    (`src/shell/InlineConfirm.tsx`, both shapes); on a phone the scorer or
    organiser loses their place. It always did; now it can be fixed once:
    focus Yes on open and the action on close, with a test. Found by the
    `ui-reviewer` pass on `engineering-rigour.md` WI-3 (2026-10-23).
- [ ] Save outcomes are live regions that arrive already filled.
  - The capture's "Saved", the correction's "Corrected" and "Already
    recorded" are `role="status"` alerts mounted with their text inside
    (`src/score/PilotPage.tsx`, `AmendForm.tsx`, `CaptureForm.tsx`).
    VoiceOver and NVDA don't always announce a live region that appears
    already filled (`engineering-rigour.md` WI-8 review).
  - Check on a phone screen reader (VoiceOver, TalkBack). If they stay
    silent, keep one status region mounted per form and change its text.
- [ ] A competition still loading, or failed to load, keeps the last page's title.
  - `src/competitions/CompetitionLayout.tsx` titles nothing while it shows
    `PageLoader` or `LoadFailed`: only a route's page sets the title
    (`src/shell/pageTitle.ts`), and an ancestor setting one would overwrite
    its page's. The route announcer is silent until the page loads.
  - A fix: a small title component rendered only in those two branches
    (`engineering-rigour.md` WI-8 review).
- [ ] Other number metrics still take what only looks like a number.
  - `toMeasured` (`src/score/typed.ts`) reads a non-duration Number metric
    with `Number(...)`, so "0x10" in a distance box is sent as 16 and "1e3"
    as 1000. Flight times now refuse these (`decimal`,
    `engineering-rigour.md` WI-6). Applying it to every metric would also
    refuse a sign, and whether any class takes a negative number is the
    class's to say (law 4), so it wants that settled first. Found by the
    `ui-reviewer` pass on WI-6 (2026-10-23).
- [ ] Touch targets for checkboxes, radios and switches.
  - The coarse-pointer rule in `src/index.css` brings Mantine's buttons,
    text and select inputs, flag choices and menu items to 44px, but not
    Checkbox, Radio or Switch (`engineering-rigour.md` WI-1). Their labels
    are clickable, and they sit only on organiser setup screens and the
    competitions filter, not the scorer's capture form. Growing their hit
    area means padding each one's body without moving its description.
    Found by the `ui-reviewer` pass on WI-1 (2026-10-23).
- [ ] Mantine's open Menu fails axe's aria-required-children.
  - Mantine's Menu dropdown (`role="menu"`) holds a focus sentinel,
    `<div role="presentation" tabindex="-1" data-autofocus>`, which axe
    refuses as a child of a menu. It is Mantine's markup, and predates the
    build id line (`engineering-rigour.md` WI-9).
  - `src/test/a11y.test.tsx` checks the open person menu with that one rule
    off. Recheck on a Mantine upgrade, or try `trapFocus={false}` if keyboard
    use stays sound without it.
- [ ] `scoringTeams.test.tsx` and `protectionGroups.test.tsx` can time out on a busy machine.
  - On 2026-10-27 the pre-push gate failed once at
    `src/organise/scoringTeams.test.tsx:107`. There,
    `findByRole('textbox', { name: 'Team name' })` gave up at Testing
    Library's default 1 s. It passed three times alone and in the full suite
    straight after.
  - Later the same day, on a Markdown-only change, two of the 44 files
    timed out, `src/organise/protectionGroups.test.tsx:48`
    (`findByRole('textbox', { name: 'Group name' })`) among them. The full
    suite passed straight after. Both are organiser setup screens, so the slow
    first render may be shared.
  - Find what makes the first render slow there. Raise the timeout only if
    nothing in the page is at fault. If other files flake the same way,
    consider a suite-wide `asyncUtilTimeout`.
  - **Another file flaked 2026-11-17** (`per-round-parameters.md` final gates):
    `src/organise/entryRulings.test.tsx:95` ("sends one annul-entry…") timed
    out in a run where `npm run build` was competing for CPU; the full suite
    passed straight after (933/933) and alone. The "other files flake the
    same way" condition above is now met.
- [ ] `e2e/competition-day.spec.ts` failed once on the phone project.
  - On 2026-10-27, during `pilot-groups.md`'s final gate run, it failed once
    as the first test of a full `npm run e2e`. It passed alone straight
    after, and in two full runs after that. The trace was overwritten
    before it was read, so the cause is unknown.
  - The setup page now also reads `/pilot-groups`, which can add the group
    picker under the person search after the page settles. If it fails
    again, keep the trace and check for a layout shift under the
    `Enter someone` search first.
  - **Partly addressed 2026-11-12** (`competitor-draw-and-standings.md` WI-11):
    two more phone-project failures reproduced at the same step — the capture
    policy radio unchecked after `page.reload()`, before the save had reached
    the engine. The step now waits for the page's "Saved." status before
    reloading, and two consecutive full runs passed. The layout-shift cause
    above is not ruled out; keep the trace if it flakes again.
- [x] `docs/architecture.md` doesn't mention the format check, build id or
  smoke check.
  - Its CI/CD row still reads "lint, build and test" (`engineering-rigour.md`
    WI-3 and WI-9 review). A one-line fix under `docs/`, so it waits for the
    owner's OK.
  - **Discharged 2026-10-23:** the CI/CD row now lists the whole pipeline.
- [ ] Draw review lists every phase's protection violations.
  - `GET /draw-diagnostics` reports violations for each live phase, but the
    review screen shows the live phase's draw. Once a flyoff is drawn, the
    preliminary's violations appear in its "Kept apart" list, named only by
    round (`draw-diagnostics-task-round.md` WI-1 falls back to `Round n` for
    them).
  - Decide whether to filter to the reviewed phase or label each line's
    phase.

- [x] The day board can't list a reflight group after a reload.
  - **Discharged 2026-11-03** (`ss_reflight-group-marker.md`, landed in the engine): each group carries `kind` (`Draw` or `Reflight`) on `/competition` and `/task-round-recording`. `src/organise/reflights.ts` `reflightGroups` reads them from the server, and `ReflightsPanel.tsx` no longer keeps its own copy.
- [ ] A flight-scope penalty on an entry is sent without a flight.
  - The engine's `/record-entry-penalty` now takes `flightSequence`, which must name the flight for a flight-scope penalty. `src/organise/EntryRulings.tsx` sends `null` for every scope, and the form offers every scope the class allows, so a flight-scope pick is refused.
  - Ask for the flight when the scope is `Flight`, or leave flight scope off the entry form.
- [x] Reflight refusals have no next-step copy.
  - **Discharged 2026-11-02:** `src/common/explainCommand.ts` maps each reflight code the screens can hit; the refusal tests in `src/organise/reflights.test.tsx` cover four of them.
- [ ] The conduct-ruling form reports a missing input in one panel message.
  - Validation failures in `DiscretionaryPenaltyForm` go to one string in the
    confirm panel. Focus doesn't move to the field at fault and no field shows
    `error`. It adds to "The rulings' missing-input messages sit apart from
    their fields" (`discretionary-penalties.md` WI-2); fix them together.
- [ ] The penalty list can't name a task-round.
  - It reads `/competition-penalties`, whose `CompetitionPenaltyView` carries
    no task-round or competitor id, so a task-round penalty shows its scope
    only (it used to name the round). Results still shows the round, from the
    event log. The list moved with `director-shell-run-the-day.md` WI-6
    (`src/organise/CompetitionPenalties.tsx`).
  - If the organiser needs it, raise an `ss_` story for the coordinate on the
    view (`discretionary-penalties.md` WI-3).
- [ ] "Zero the task" and "Zero the round" don't prompt for a task-round.
  - The task-round is optional in the form; the engine's
    `zeroEffectRequiresTaskRound` refusal is explained after the fact
    (`discretionary-penalties.md` WI-2).
- [x] Source comments still state the old "Phone first" / 375 px rule.
  - `src/shell/Shell.tsx` (its opening comment, "Phone first") and
    `playwright.config.ts` (the `phone` project's comment, "every screen
    checked at 375 px") restated the old phone-first rule that
    `persona-viewports.md` replaces with the persona-viewport rule.
  - **Shell.tsx reworded 2026-11-11** (`competitor-shell.md`
    WI-4): its comment now names the persona-viewport frame choice.
  - **playwright.config.ts reworded 2026-11-11**
    (`director-shell-run-the-day.md` WI-14): its comment now names the
    375 px floor of the persona-viewport rule. Discharged.
- [x] The list and landing fold `/competition` to find the competitions the
  person is entered in.
  - `competitor-shell.md` WI-2 (built 2026-11-11) and
    `competitor-refinements.md` WI-1 (built 2026-11-12): the landing and the
    list's "My competitions" filter read `/competitions`, keep today's, then
    fold each one's `/competition` (about 50 KB each) to learn whether the
    person is a live competitor. Usually one or two reads, and the
    competition's own pages read the same key, but it is a fold where a read
    would do.
  - **Wider since 2026-12-27** (`my-competitions-by-default.md` WI-1): the list
    opens on "mine" at any date, so it reads the record of every competition
    the person doesn't organise, about 50 KB each, kept for five minutes. The
    cost grows with every competition ever held; only the engine read fixes it.
  - A "my competitions" (or "my entries") engine read would make it one call;
    raised as `ss_my-competitions-read.md` (see `deferred-decisions.md`).
  - **Discharged 2026-12-28** (`ss_my-competitions-read.md` WI-1): both ask
    `/my-competitions` once.
- [ ] The landing stays on the list when it couldn't tell which competition is
  theirs.
  - `competitor-shell.md` WI-2 (built 2026-11-11): a failed `/competition` fold
    reads as "not one of mine", so the person falls back to the list rather
    than the app blocking on one record. Acceptable (the list is reachable and
    every competition's page retries the read), but a real entry could be
    skipped for that session. Revisit with the "my competitions" read above.
  - The list now says when a record couldn't be read, and offers a retry
    (`my-competitions-by-default.md`, 2026-12-27). The landing's direct route to
    Enter is still skipped, and likewise when `/competitions` itself failed
    first: after a retry the person stays on the list, one tap from Enter.
  - **Narrower since 2026-12-28** (`ss_my-competitions-read.md` WI-1): one read,
    `/my-competitions`, not one per competition. What is left is the last case
    above, for either read.
- [x] Cards can move while the list finds the person's competitions.
  - `my-competitions-by-default.md` WI-2: cards appear in date order as each
    `/competition` record arrives, so one can land above a card about to be
    tapped. Waiting for every record would hide the known ones on a slow
    connection. The engine read (`ss_my-competitions-read.md`) removes it.
  - **Discharged 2026-12-28** (`ss_my-competitions-read.md` WI-1): the list
    waits for the one read, then shows everything together.
- [ ] The competitor frame reads a full `/competition` on every competition page.
  - `competitor-shell.md` WI-4/WI-5 (built 2026-11-11): to decide `ownFirst`,
    `src/shell/Shell.tsx` and `src/competitions/CompetitionLayout.tsx` each
    read the full record with `useCompetitionRecord` — the same cached
    `/competition` key the competition's pages already read, so one network
    read, but a ~50 KB record the shell did not read before for every
    competition page (all users, not only competitors).
  - The same "my competitions"/summary-carries-my-entry engine read that would
    fix the landing fold would make this one small summary per page. That read
    exists since 2026-12-28 (`/my-competitions`, `ss_my-competitions-read.md`);
    the frame doesn't use it yet.
- [ ] The competitor's My draw and a pilot's breakdown read one task-round
  result per round.
  - `competitor-draw-and-standings.md` (built 2026-11-12): My draw reads
    `/task-round-result` once for each of the person's closed task-rounds, and
    the pilot breakdown once for each task-round the pilot is drawn in (8 rounds:
    8 reads of about 9.9 kB per poll). Fine at club scale; a pilot-results read
    in the engine would make each one call.
  - The engine answers it today (the N reads), so no `ss_` story is raised. The
    same shape as "One recording read per task-round on the Score list".
- [ ] The competitor's Standings and My draw read task-round state once.
  - `competitor-draw-and-standings.md` (built 2026-11-12): both read
    `/competition` once and never poll it (`docs/architecture.md` §7), so a
    task-round completing mid-session needs a refetch to move under My draw's
    "hide completed" filter or to show its result. The same as
    `ResultsHome`'s Rounds list.
  - A narrow, pollable task-round-state read in the engine would fix it; not
    needed at club scale today.
- [ ] The detailed view keeps polling a competition finalised mid-session.
  - `detailed-view-in-progress.md` (built 2026-11-13) keys its read-once/poll
    switch off the latest finalisation on `/competition`, which is never polled
    (`docs/architecture.md` §7, above), so a viewer who has the page open when
    the competition is finalised keeps polling and keeps the **Provisional**
    marker until a remount or window-focus refetch. The same as `ResultsHome`'s
    **Provisional** badge.
  - Benign at club scale (a few extra polls); a pollable finalisation read would
    settle it.
- [ ] The detailed view polls the full-payload event log while provisional.
  - `detailed-view-in-progress.md` WI-3: the view is live while a competition is
    in progress, so `useEventLog` polls
    `/competition-event-log?IncludePayload=true` with the page. That read
    returns the whole log with payloads and grows through the day, but the
    detailed view needs it only for its Incidents column (penalties).
  - Options: read the log once and let penalties wait for a reload; read the
    lighter `/competition-penalties` instead (it names no Entry/Flight-scoped
    penalty, which is why the detailed view reads the log — `results/penalties.ts`);
    or have the engine project penalties onto a batched entry read (`ss_` story).
- [ ] The finalise dialog completes every open round behind one button (law 5).
  - "Complete all rounds" (`src/organise/FinaliseCompetition.tsx`, moved there
    from Results by `director-shell-run-the-day.md` WI-9) sends one
    `/complete-task-round` per open round after the finalise refusal
    `finalise.notEnoughRounds`/`notEnoughTasks`. Law 5 forbids hiding a batch of
    commands behind one button; this is the only such control left.
  - Preserved unchanged by `director-shell-run-the-day.md`, which only moves it,
    and raised for the owner: amend law 5 for this case, or complete round by
    round. See `deferred-decisions.md`.
- [x] The entry card's combined points cell is untested for a value scored both
  before and after normalising.
  - `rowsFor` (`src/score/EntryOutcome.tsx`) renders a value's pre-normalisation
    award(s) then its post-normalisation award(s) in one cell, but the fake
    (`src/test/fakeEngine.ts`, `scoreSpecs`) excludes a metric declared in
    `normalised` from the pre-normalisation terms, so no test can produce both
    on one row. No seeded class scores one metric both ways, so the ordering
    (and the `"512 · 50 after normalising"` shape) is only checked by eye.
    Raised by the `entry-card-normalised-points.md` UI review.
  - Fix by giving the fake a task that scores one metric in both lists, and
    asserting the cell, when a class next needs it.
  - **Discharged 2026-11-13** (`entry-card-results-table.md` WI-3): the card
    has separate Raw and Normalised columns, so one cell no longer mixes the
    two; a value scored both ways renders two independent cells. The fake
    still cannot produce such a row and no seeded class needs it.
- [x] The Results standings poll one `/task-round-result` per drawn round.
  - `results-standings-round-scores.md` (built 2026-11-17): with round columns
    open, `src/common/Standings.tsx` polls every accepted task-round at the
    standings' interval through the shared `useTaskRoundResults` — 8 reads of
    about 9.9 kB per poll on a big screen. The same N-read shape as "The
    competitor's My draw and a pilot's breakdown read one task-round result per
    round"; a pilot-results (or competition-wide round-results) read in the
    engine would make it one. Fine at club scale; no `ss_` story raised.
  - **Discharged 2026-12-14** (owner request): the standings' round columns and
    their "Show round scores" toggle were removed, so `Standings.tsx` makes no
    task-round reads; the Detailed view carries round scores.
- [x] Round columns push the Score column off-screen on a phone.
  - `results-standings-round-scores.md` (`ui-review`, 2026-11-17): at 375 px the
    table scrolls inside its own container, so the page does not scroll
    sideways, but once round columns are open the viewer must scroll right to
    see the overall Score, and Mantine's scrollbar is a weak affordance. Pin
    Place/Pilot/Score, or add a "scroll for more" hint, if viewers miss it.
  - **Discharged 2026-11-17** (`standings-round-columns-phone.md` WI-1): round
    headers wrap at word boundaries on a phone, Place and Score are pinned to
    the table's edges, and a one-line hint says the Score stays in view.
- [x] A failed round-column read has no retry or refusal of its own.
  - `results-standings-round-scores.md` (`ui-review`, 2026-11-17): unlike the
    detailed view, which shows `LoadFailed` with retry or a `RefusalNotice`, the
    standings' round columns degrade to dashes plus one dimmed "couldn't load
    some rounds" line. A `score.*` refusal on one round is not explained there
    (the standings' own refusal notice covers its own read). Add a per-column
    retry/refusal line if a competition reports it.
  - **Discharged 2026-11-17** (`standings-round-columns-phone.md` WI-2): the
    column's header now carries its plain-words refusal and a Try again button
    that retries just that read.
- [ ] Try TypeScript 7 once `typescript-eslint` supports it.
  - `engineering-rigour.md` WI-5 (found 2026-10-23, handed here on closure
    2026-11-17). At the time `typescript-eslint` 8.72.0 (and canary
    8.72.1-alpha.8) required `typescript >=4.8.4 <6.1.0`, while TypeScript 7.0.2
    was out. The rest of WI-5 is done: `noUncheckedIndexedAccess`, type-aware
    linting, no casts, and the recorded decision against
    `exactOptionalPropertyTypes` (`deferred-decisions.md`).
  - Revisit when `typescript-eslint` accepts TypeScript 7: bump the toolchain
    and fix what `tsc` and lint flag. No UI behaviour depends on it.
- [ ] `openapi-typescript` runs on TypeScript 6 through an npm override.
  - Found 2026-12-18 taking Dependabot's TypeScript 6.0.3 bump.
    `openapi-typescript` 7.13.0 (the latest) still declares a peer of
    `typescript ^5.x`, so `package.json` `overrides` points it at the
    project's TypeScript. `npm run api:check` regenerated `src/api/schema.d.ts`
    byte-identically under 6.0.3.
  - Remove the override once `openapi-typescript` widens its peer range.
- [ ] Dummies offered on classes with no group size. `MakeDrawForm.tsx` shows the Dummies select on every class, so a draw on an NZ operational-group class can ask the Contest Director to fly a dummy that changes nobody's score. Waiting on the owner's answer to SoarScore2's `SoarScore2/kanban/backlog/dummies-on-tasks-without-group-size.md`; then hint or hide without branching on class (`draw-dummies.md`).
- [ ] Metric pickers read dummy flights. `orderedMetricRefs` and `detailedMetricRefs` (`common/resultMetrics.ts`) count a dummy row's flights when choosing columns; harmless while a dummy flies the same task, untested (`draw-dummies.md`).
- [ ] Multi-task draw preview ignores dummies. With dummies on, `MultiTaskShapePreview` in `MakeDrawForm.tsx` still describes the no-dummy shapes for a phase with a size per task (`draw-dummies.md` WI-4b covered the single size only).
- [ ] Dummy score rows not seen against a real engine. The browser check drew with dummies but opened no dummy entry, so the real `referenceOnly` rows (empty `competitorRef`) and `awaitingDummy` are only exercised by the fake engine (`draw-dummies.md`).
- [ ] The capture-policy panel's offered-modes list has no exhaustiveness guard. `OFFERED_MODES` (`src/organise/CapturePolicyPanel.tsx`) is a hand-maintained subset of `Schema<'CapturePolicyMode'>`. When the regenerated schema drops `AnyRegisteredPerson` the list compiles unchanged, but a future engine-added mode would silently render the "no longer offered" alert instead of failing `tsc` (`remove-any-registered-person-capture-mode.md` review, 2026-12-10). Add a compile-time exhaustiveness check when the schema next changes.
- [ ] A pilot who flies two dummies in the same group can't resume the second. `DummyPage` finds a dummy's entry as the flyer's `Original` in the dummy's group (`findOriginalEntry` with `groupId`); two live ones there are ambiguous, so it answers nothing and the page offers a fresh `open-entry`, which the engine refuses with `openEntry.dummyAlreadyFlown`. No read carries an entry's dummy label (`EntrySummary`, `EntryView`), so the UI can't tell them apart; an `ss_` hand-over to expose the label would settle it (`fill-open-dummy.md` WI-4). The same gap means an Open dummy's chosen flyer lives only in the page's state: after a reload or on another device a half-saved dummy needs the same flyer picked again, and a different one is refused with `openEntry.dummyAlreadyFlown` (`ui-reviewer`, WI-5).

- [ ] The detailed results page waits on the penalties read.
  - `penaltyList` in `src/results/DetailedResults.tsx` sits with the reads that
    replace the page with an error when one fails and has no data. Penalty
    notes are secondary, so a failed `/competition-penalties` could show the
    matrix with a warning instead (raised by the `ui-reviewer` run over
    `ss_penalty-placement-read.md`).
- [ ] e2e guards: console filter drops every failed resource.
  `onConsole` in `e2e/guards.ts` ignores any `console.error` that starts with
  "Failed to load resource", so a failed asset load (script, font, image) is
  never reported: only engine-origin responses are judged (`onResponse`).
  Judge failed non-engine requests too, or narrow the filter to engine URLs
  (raised by the `ui-reviewer` run over `e2e-foundations.md`).
- [ ] e2e coverage report: a filtered run looks like the whole suite.
  `e2e/coverage-reporter.ts` prints "never called" lists from only the tests
  that ran, so `npm run e2e -- sign-in` shows a long list as if it were the
  suite's. Label it "this run's tests" (`e2e-foundations.md`).
- [ ] e2e fixtures: `no-empty-pattern` disable has no reason.
  The `eslint-disable-next-line no-empty-pattern` above `drawnCompetition`
  in `e2e/fixtures.ts` needs a reason comment (Playwright requires the
  destructuring pattern even when no fixture is used) (`e2e-foundations.md`).
- [ ] e2e competition-day: the landing branch doesn't check it landed on this
  test's competition. In `e2e/competition-day.spec.ts`, the "Your entries"
  branch asserts nothing about which competition it shows (only the list
  branch finds the card by `name`), because Tama may be entered in another
  parallel test's competition. The later `goto(competitionPath)` pins the
  status assertions, so only the landing step is loose. Assert `name` on both
  branches, or say why not (`e2e-foundations.md`).
- [ ] e2e coverage: `/bind-parameter` is no longer called by any journey.
  The fixture seeds class values from Node, which the coverage report doesn't
  count, and no journey binds through `ParametersPanel` (Vitest covers it).
  Add a journey that binds a value through the screen in an `e2e-` story
  (`e2e-foundations.md` decisions).
- [ ] e2e: wall time far above the reporter's.
  Two final `npm run e2e` runs of `e2e-foundations.md` took over 180 s to
  return while the reporter showed about 40 s. Not investigated (engine or
  dev-server start and stop, report writing, or the coverage reporter are
  suspects). Time the phases before trusting the run length.
- [ ] e2e guards: known axe violations.
  - **Found** when the guards first ran over the e2e journeys
    (`e2e-foundations.md` WI-5, 2026-12-18), at serious or critical impact.
    `KNOWN_AXE` in `e2e/guards.ts` skips each by route pattern, rule and the
    violating node's target selector (generated Mantine ids match as a
    pattern), so a new node of the same rule on the same route still fails.
    Fixing one means deleting its entry there.
  - **`color-contrast`**: link text in the Standings table (`/competitions/:id/results`),
    dimmed text on the landing and the competitions list, and the incidents
    dialog on `/competitions/:id/results/detailed`.
  - **`aria-required-children`** on a Mantine combobox dropdown with no
    options, on `/` and `/competitions`.
  - **`scrollable-region-focusable`**: the horizontally scrolling tables on
    `/competitions/:id/results/detailed` and the task-round detail
    (`/competitions/:id/organise/day/0/1/1`) and a scroll area on
    `/organise/new-competition` (seen intermittently) can't be reached by
    keyboard.
  - **`label-content-name-mismatch`**: the "Annul entry…" button's
    `aria-label` is "Annul <entry label>" (built as `Annul ${label}` in
    `src/organise/EntryRulings.tsx`), so the visible words ("Annul entry…")
    aren't in its name. `KNOWN_AXE` matches the target selector, not the label. Changing it means changing the
    Vitest and e2e queries that find it.
  - **`aria-prohibited-attr`**: a Mantine `Loader` (`.m_b34414df`) on the
    task-round detail (`/competitions/:id/organise/day/0/1/1`), seen only
    when a scan catches the page loading.
  - **`color-contrast`, withdrawn pilot's row** on the task-round pilot list
    (`/competitions/:id/score/0/1/1`): the disabled `NavLink` Mantine dims
    (label and "Withdrawn") falls under the threshold. Seen by
    `e2e/capture-refusals.spec.ts` (`e2e-capture-refusals.md`).
  - **Fixed in the story:** the incidents dialog's close button had no name
    (`button-name`, critical); it is now "Close".
- [ ] E2E for an organiser's correction (D4) and amend refusals. `e2e-score-corrections.md` covers competitor and scorer corrections only; an organiser amending under a restrictive capture policy, and the engine refusing an amender the policy bars, have no real-engine journey.
- [x] A fresh reflight entry looks recorded, and gives no notice when saved.
  - **Discharged 2026-12-20** (`reflight-entry-capture.md`, PR #30): the form opens directly and a save shows "Saved"; `e2e/reflights.spec.ts` `recordReflight` drives it that way. Found by `e2e-reflights.md` (2026-12-19). Found by `e2e-reflights.md` (2026-12-19).
  - **What a competitor sees** on her pilot page, once the organiser has opened her `Entitled` or `Filler` entry: the entry's form is the closed "Additional flights or metrics" disclosure with "Nothing is missing", and a "Correct a recorded value…" button over a result that reads "No result". Nothing says a flight is expected. She has to open the disclosure and press "Add a flight". For a single-flight class the form says "Nothing is missing." and offers no way to add one at all (`isSingleFlight`, `src/score/CaptureForm.tsx` `addFlight`), so such a reflight can't be recorded from here. That last case is not covered by a test.
  - **Cause:** `ReflightEntry` in `src/score/PilotPage.tsx` passes `entered` always true, and `CaptureForm` closes its form for any `target.entryId`, which is right for an entry that already holds flights and wrong for one that holds none.
  - **No notice:** unlike the Original, a reflight's save sets no "Saved. SoarScore has it." (`onSaved` only remounts the form), so the e2e journey waits for the entry's result instead.
  - **Fix shape:** an entry with no flights opens its form like a new one (rows from `initialFlightCount`, "Record flight(s)" heading), keeping its `entryId`. Vitest in `src/score/reflightEntries.test.tsx`. Not done in the e2e story: it changes the shared capture form.
  - The journey drives today's screen (`e2e/reflights.spec.ts`, `recordReflight`); change it with the fix.
- [ ] e2e guards: known axe violations from `e2e-reflights.md` (2026-12-19). `KNOWN_AXE` skips them; fixing one means deleting its entry.
  - **`label-content-name-mismatch`** on the task-round detail (`/competitions/:id/organise/day/0/1/1`): the reflight section's buttons ("Add reflight group…", "Assign spots…", "Open entry for …", "Record reflight ruling…", "Annul this reflight entry") carry `aria-label`s longer than their visible words, which drop the words' ellipsis and add the round. Same cause as the "Annul entry…" item above; one change to the labels fixes both.
  - **`scrollable-region-focusable`** on the same route: the result tables of a task-round with a reflight group scroll sideways and can't be reached by keyboard (as on the detailed results).
  - **`color-contrast`** on `/competitions/:id/results`: small dimmed text under a pilot's name in the Standings table once a result is tied (`=1`).
  - The reflight-button and Standings entries in `KNOWN_AXE` match any small light button on the day detail and any small dimmed text in the Standings' second column, so they would also hide a new defect of that shape. Narrow them when the labels are fixed.
- [ ] The per-round penalty form's Task-round hint understates when one is needed.
  - `src/organise/CompetitionPenalties.tsx` says the field is optional and
    "A penalty that zeroes a score needs one", but the engine also refuses a
    points deduction without a task-round
    (`recordPenalty.deductionRequiresTaskRound`, seen by
    `e2e-organiser-rulings-and-history.md`). The refusal is explained after the
    fact. Ask for one when the chosen penalty deducts, or fix the hint.
- [ ] Per-round values are offered for rounds whose task does not use them.
  - Details & settings (`src/organise/ParametersPanel.tsx`) lists every
    per-round parameter in every round. The engine refuses one the round's
    task doesn't use (`competition.parameter.notConsumedByTask`). Show only the
    parameters the round's task uses (`e2e-organiser-rulings-and-history.md`).
- [ ] A competition name with no spaces widens the phone's navigation drawer.
  - A 64-character unbroken name (an e2e run named a competition after a class
    content hash) made the phone layout 922 px wide, so the whole page shrank
    to fit and header, footer and buttons mis-hit. Real names have spaces, so
    it is rare; wrap or truncate the name in the shell's navigation
    (`e2e-organiser-rulings-and-history.md`).
- [ ] The e2e journeys for the rest of the organiser's day don't cover everything.
  - `e2e-organiser-rulings-and-history.md` doesn't drive the penalty on one
    entry (the flight-scope defect above), "Zero the task" and the other
    non-points effects, tie-break rulings, correcting a tape after the draw, or
    a per-round value used by a capture. Score cards are `e2e-score-cards.md`.
- [ ] The per-round e2e test depends on the engine's seeded classes.
  - `e2e/organiser-rulings.spec.ts` finds its class from the definitions and
    skips itself if none leaves a per-round value to a task that uses it, so
    that coverage could vanish silently if the seed changes. Its task lookup
    string-searches the definition for the parameter name, and several
    selections go by option index (`e2e-organiser-rulings-and-history.md`).
    The `KNOWN_AXE` "Annul this entry" selector now tolerates trailing
    attributes (phone and desktop name the node differently).
- [ ] Shared e2e steps duplicated. `e2e/results-drill-down.spec.ts` and `e2e/score-corrections.spec.ts` each carry their own copy of the "open an entry, record a flight" steps (F5J field labels); hoist into `e2e/helpers.ts` once the open e2e stories have merged (`e2e-results-drill-down.md`, 2026-12-19).
- [ ] Flaky `sign-in.spec.ts` on desktop. One of five full `npm run e2e` runs failed `an organiser signs in, sees the globals and their role, and signs out` on desktop with a guard problem; the next four runs passed. Cause not found (`e2e-results-drill-down.md`, 2026-12-19).
- [ ] e2e guard known-violation selectors depend on the page's state. `e2e-live-views.md` WI-2 widened two `KNOWN_AXE` entries in `e2e/guards.ts` for the same defects listed under "e2e guards: known axe violations": axe adds `[data-variant="light"]` to the "Annul this entry" button's target when two entries are listed, and names the detailed results' table scroller as `.m_c0783ff9` when it is the page's only one. Fixing the defects (not the matching) retires both.
- [ ] E2E every-class covers one task per class, on the phone only. `e2e/every-class.spec.ts` (`e2e-every-class.md`) records one entry in the first task-round of the first phase of each of the 23 seeded classes. The other tasks of a catalogue class (F3K's A to N, F5K's A to E), later phases (flyoffs), and the desktop project are not run. Extend if a class's second task is found to break.
- [ ] The guards scan a page mid-interaction. `e2e/guards.ts` scans 700 ms after a navigation, whatever the page is doing. A capture form being filled quickly gets scanned while a flag's highlight is mid-slide (Mantine's `respectReducedMotion` is off, so `reducedMotion` emulation does not help), and axe reports a `color-contrast` that is not there once it settles. `e2e/every-class.spec.ts` waits for the scan to finish on the still form before filling. A guard that waits for animations to finish (or retries a contrast violation once after a pause) would spare other journeys the same workaround.
- [ ] E2E every-class registers people it never removes. `e2e/every-class.spec.ts` registers extra pilots through `/register-person` for classes with a group minimum above two (F3K asks for five), as the fixture's competitions do too; they accumulate in the e2e engine's database for as long as it lives (it starts fresh each run, so only within one run).
- [ ] e2e competition-day: landing card may be on a later page. `e2e/competition-day.spec.ts` clicks its competition's card on the "My competitions" list only when it is on the first page (the list pages at ten, and the parallel journeys enter Tama in many competitions today). The list-card click is therefore no longer guaranteed; give the card a deterministic route (a search box or a page-aware find) (`e2e-capture-refusals.md`).
- [ ] e2e capture refusals: texts for `auth.capturePolicy.notOwnEntry`, `openEntry.competitorWithdrawn` and `openEntry.taskRoundClosed` are not driven through the screen. `e2e/capture-refusals.spec.ts` checks the engine's code for each with a direct call and what the screen offers, but the UI refuses these before sending (law 6 and the mirror in `src/shell/access.ts`), so only `auth.capturePolicy.denied` (a policy changed under an open form) is read back as screen text. The texts for the other codes stay in Vitest (`explainCaptureFailure`) (`e2e-capture-refusals.md`).

- [ ] A reflight's "Saved" notice never clears. It stays after later edits, as
  the Original's does on the pilot page (`reflight-entry-capture.md`, review
  2026-12-19). Clear it when the form is next edited.
- [x] `competition-day.spec.ts` and `pilot-groups.spec.ts` fail on the second repeat of `--repeat-each`.
  - **Discharged 2026-12-20** (`e2e-flake-watch.md`): both now put `testInfo.repeatEachIndex` beside the project name in the competition and pilot-group names, as `reflights.spec.ts` does. `npx playwright test --repeat-each=5` passes clean (385 passed, 115 skipped, 0 failed, 11.5 min locally).
  - Found 2026-12-19: not a flake, a fixed name. `competition-day.spec.ts` created "E2E open (<project>)", so the repeat's competition was a second card of that name (strict-mode violation); `pilot-groups.spec.ts` got `pilotGroup.nameTaken` (409) on `POST /create-pilot-group`.
- [ ] The `e2e-flake-watch` job has never run. Dispatch it once (`workflow_dispatch`, default 5) and check the secret, the engine checkout, the real duration against the 60-minute timeout, and the artifact upload (`e2e-flake-watch.md`, 2026-12-20). Its setup is also a copy of the `e2e` job's; fold the two into a reusable workflow if they drift.
- [ ] The below-minimum Finalise dialog has no browser viewport check and no test for `finalise.notEnoughTasks` or "Complete all rounds" followed by a still-short refusal (`finalise-below-minimum.md`, 2026-12-20). It reuses the existing confirm panel and a wrapping `Textarea`, and the tasks path shares the rounds code, but neither has been seen at 375 px or about 1280 px against the engine with PR 53.

- [ ] Score cards: two checks never made (`score-cards-print.md`, 2026-12-21). QR scannability at 17 mm (8 per sheet) and 22 mm (4 per sheet) from a real print, and that a signed-out scorer who scans a card returns to the entry after sign-in (`Auth0Session.tsx` sets `appState.returnTo`, so it likely holds).
- [ ] Score cards: promised but not built (`score-cards-print.md`, review 2026-12-21).
  - No reflight marker in the header.
  - `CardColumn.beforeLaunch` is computed and tested but the view never reads it, so a before-launch metric (F3K task E's target time) prints as an ordinary column with nothing marking it as filled in before launch.
- [ ] Score cards: a 10-row card is about 3 mm a row at 4 per sheet, tight to write in. Rows are capped at `MAX_ROWS` (10). Consider one card per sheet for such tasks.
- [ ] Score cards: the preview mounts every card, each with its own QR SVG, even though only a scrolled preview is shown. Hundreds of cards in a large competition cost a lot on mount. Render the first few sheets for the preview and all of them only to print. The pilot list in `ScoreCardsPage.tsx` also relies on `set.cards` already being sorted by number.
- [ ] Score cards: the sheet preview (281 mm wide) scrolls sideways inside its box at 1280 px.
- [ ] A save that fails with the signal down says nothing until the page fails over (`e2e-field-conditions.md`, 2026-12-21).
  - The save's mutation error state is dispatched only after its `onSettled`
    settles (`src/score/queries.ts` `useSaveFlights` awaits
    `useRefetchRuling`'s invalidations, and the re-reads they trigger retry for
    the ~3 s window `retryUnlessRefused` allows); by the time it lands, the
    re-reads' failure has flipped the page to `LoadFailed` (`entryReads` fails
    on the recording read) in the same render. So `CaptureForm`'s "Not saved
    yet" alert — `explainCaptureFailure`'s `network.unreachable` words — never
    gets its turn, and the Save button sits busy with no word about the signal.
    What was typed survives (the draft), and the save completes after recovery;
    `e2e/field-conditions.spec.ts` pins the recovery; the missing words are left unasserted.
  - Owner to settle: let the save's own explanation show first (don't await the
    invalidations in `onSettled`), or keep the page's `LoadFailed` as the one
    explanation.
- [ ] The browser's offline event pauses reads and mutations with no word (`e2e-field-conditions.md`, 2026-12-21).
  - TanStack Query's `networkMode: 'online'` (the default, unset in `main.tsx`)
    checks `navigator.onLine` before starting a fetch: while the browser
    reports itself offline — a phone in flight mode, not a patchy connection —
    reads and mutations pause instead of failing, with no request sent and no
    "waiting for signal" word anywhere; a save pressed in flight mode sits
    pending until the browser comes back. Incidental RQ behaviour, untested.
    The e2e journeys cut the signal by failing requests instead
    (`cutSignal` in `e2e/field-conditions.spec.ts`), the patchy-connection
    shape `src/common/retry.ts` is written for.
  - Decide whether an offline word is wanted (or `networkMode: 'always'`, with
    the retry rule doing the explaining); `deferred-decisions.md` "No offline
    capture queue" stands either way.
- [ ] The stuck Save has not been tried on a real phone with the keyboard open (`score-form-save-reach.md`, 2026-12-28). Browser emulation only; check Android Chrome and iOS Safari that a focused field is never under Save, and that Save can be reached while typing: those browsers may lay the keyboard over the page, hiding the stuck Save, which emulation at a shorter height does not show.
- [ ] On a recorded entry, Save can start partly behind the tab bar when "Additional Metrics" is first opened (`score-form-save-reach.md`, 2026-12-28). A sticky button cannot rise above the top of its own form, so it pins only once the panel is scrolled up (under 100 px).

- [ ] An organiser's competitions list on a phone leads with the open filter bar.
  - Where the landing can't pick one competition, an organiser who competes
    scrolls past the switches and the filters to reach a card's **Enter**; a
    competitor's filters are folded (`competitor-shell.md` WI-10 folds them
    by person, not by width).
  - Seen at 375 px while building `organiser-pilot-phone-route.md`, which
    left it: the owner's call whether the fold should follow the width too.

- [ ] The signed-in pilot's own name in Standings is under 4.5:1 in the light scheme (`shared-status-and-headings.md`, 2026-12-28). The link's blue on the highlighted row's pale blue is 4.06:1. Older than the story; seen in its browser check.
- [ ] Two sideways-scrolling regions can't be reached by keyboard (`shared-status-and-headings.md`, 2026-12-28): the score cards preview (`.score-sheets-scroll`) and the group results table's scroll container at 375 px. axe `scrollable-region-focusable`, serious. Older than the story; no e2e journey scans either at that width.
- [ ] The docs still call the entry area "Score" (`shared-status-and-headings.md`, 2026-12-29). `docs/architecture.md` §4 and LADR-0001's area table, while the app says "Enter scores". Editing `docs/` needs the owner's yes.
- [ ] Run the day's list doesn't name a pilot whose entry is started but incomplete (`outstanding-by-name.md`, 2026-12-29). The row counts and names only pilots with no entry, so it can read "All n recorded" while the detail's Waiting on still lists someone. D1 asks who each task-round waits on; naming them means rewording the count.
