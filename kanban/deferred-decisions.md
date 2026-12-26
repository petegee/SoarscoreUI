# Deferred decisions

Things the project has **decided** not to do yet, with the reasoning. They are
recorded so nobody "fixes" them by mistake, and so work that needs one reopens
it deliberately rather than rediscovering it.

This is not a backlog. A backlog item is work waiting its turn; an item here
is a settled decision. When one is taken up, move it into a `backlog/` story
and delete it from here, carrying the reasoning across.

## Architecture

- **No SoarscoreUI backend, BFF or proxy.** **Decided 2026-10-02**
  (`docs/ladr/ladr-0001-ui-architecture.md`).
  - The SPA calls the SoarScore2 API directly, cross-origin, with Auth0 PKCE
    tokens held in browser memory.
  - A BFF would exist only to hold tokens. That isn't worth a server at club
    scale, and nothing else needs one.
  - Reopen if the UI ever needs shared live state (next entry); auth would
    move to the BFF at the same time.
- **No run-control and no "now flying" state.** **Decided 2026-10-02** (owner).
  - The UI sits beside the proceedings: scores are entered when practical,
    possibly a round or two late, and certainly before the day ends.
  - Scorers choose the round and pilot they're recording; nothing tracks or
    broadcasts the current group.
  - SoarScore2 has no such concept either (`TaskRoundState.InProgress` is
    never set), and adding one there would need a new glossary concept.
  - Reopen if timers, a field display or a CD broadcast are wanted. That needs
    a backend (previous entry).
- **No offline capture queue.** **Decided 2026-10-02** (owner: mobile
  connectivity at the field is usually present and acceptable).
  - A failed save is retried by the user, and unsaved form input survives a
    reload.
  - **Verified 2026-12-21** (`e2e-field-conditions.md`): exactly what the
    browser shows with the signal down — the save fails, the typed input
    survives (in the draft, through the page's `LoadFailed` and back), and the
    user's retry completes the save. One caveat raised to `tech-debt.md`: the
    save's own "Not saved yet" words never show in this shape, so the retry is
    driven by the page's explanation, not the form's.
  - Feasible later without engine changes: capture replays collide with
    stable codes (`openEntry.alreadyOpen`, `openFlight.duplicateSequence`,
    `captureMeasurement.alreadyCaptured`), so an outbox could adopt them as
    already done. `score-capture.md` already does this for a retried save:
    each step is journalled in the draft and replays are adopted
    (`src/score/capture.ts`); an outbox would add sending without the scorer.
- **No C# / Blazor UI.** **Decided 2026-10-02** (owner).
- **No engine "my competitions" (or "my entries") read — handed over.**
  **Decided 2026-11-11** (`competitor-shell.md` WI-2); **revised 2026-11-12**
  (`competitor-refinements.md` WI-1).
  - The landing and the list's "My competitions" filter need the competitions
    the person is entered in. The engine's `/competitions` row carries no
    competitor list (`CompetitionSummary.cs`) and `/entries` requires a
    competition (`FindEntries.cs`), so the UI answers it by folding each of
    today's `/competition` records — one or two, cached — plus the
    competitions the person organises.
  - **Revised 2026-12-27** (`my-competitions-by-default.md`): the list opens on
    the person's own competitions at any date, so the records read are no
    longer only today's.
  - The fold now spans the whole list, so the read is handed over in
    `ss_my-competitions-read.md`; the cost is in `tech-debt.md`.
  - The shape (a summary carrying the caller's competitor entry, or a "my
    competitions" query) is SoarScore2's to settle.

## Product scope

- **No anonymous (public) standings in v1.** **Decided 2026-10-02** (owner's
  v1 scope: results and standings for signed-in people).
  - Every engine query requires authentication.
  - Anonymous reads would need
    `SoarScore2/kanban/backlog/public-read-surface.md`, raised through a hand-over.
- **No tape authoring in the UI; no tape library.** **Decided 2026-10-06**
  (owner MVP stance, `class-parameters-and-instruments.md`).
  - Setup offers the seeded tapes or distances only. A club needing a new
    tape asks the owner, who adds it to the engine's seed catalogue out of
    band.
  - A club-wide library with its own screen, and setup picking a subset
    from it, was handed over (as `ss_tape-library`,
    2026-10-06) and then withdrawn the same day when the owner chose the
    seed-only stance. Reopen deliberately: it needs engine storage plus the
    snapshot-vs-reference decision, raised through a new hand-over.
- **No "enter the whole pilot group" button.** **Decided 2026-10-23**
  (`pilot-groups.md`; the engine's `pilot-groups.md` Out of scope).
  - The field panel enters a group's members one `register-competitor`
    each. Law 5 forbids a button that hides a batch, and the engine
    deliberately has no bulk-entry command.
  - Reopen through an `ss_` hand-over for a new engine command, never a UI
    loop.
- **No shared (club-visible) pilot groups.** **Decided 2026-10-23**
  (`pilot-groups.md`): a group is its owner's alone, the engine's v1
  ownership model. Reopen with the engine's
  `SoarScore2/kanban/backlog/shared-pilot-groups.md`.
- **No per-pilot scoresheet (dropped-score marking).** **Decided 2026-11-11**
  (`competitor-draw-and-standings.md`); **narrowed 2026-11-12**
  (`detailed-results-running-totals.md`).
  - A pilot's round-by-round breakdown shows the engine's per-round raw and
    normalised scores and now its per-round running totals; the engine still
    exposes no marking of which task-round scores were dropped, so the UI can't
    show the drop without working out the policy itself, which is law 3. No gap
    figures either.
  - The per-round running total this entry also covered shipped 2026-11-13
    (`ss_per-round-totals.md`, the engine read, and
    `detailed-results-running-totals.md`, the UI), so it is no longer deferred.
  - Reopen the drop marking via an engine read through an `ss_` story. Same
    stance as `results-and-standings.md`'s out-of-scope scoresheet.
- **The entry card shows the engine's terms, not the entry's overall score.**
  **Decided 2026-11-13** (owner, `entry-card-results-table.md`).
  - The Score/Enter card's "Results" table lists each recorded value with the
    points the engine gave it in Raw and Normalised columns. The line that
    carried the entry's `rawScore` and pre-normalisation score ("Score 991.51 ·
    before normalising in the group 584") is removed: on the pilot's phone it
    was clutter beside the new columns, which are the engine's own breakdown.
  - The entry's result stays on Results (pilot and task-round pages) and
    Standings, and adding the totals here would be law 3.
  - No separate legend line either; the column headers carry the meaning
    (`PilotResultsPage` keeps its one-line legend for Results).
  - Reopen if a pilot needs the entry total at the point of capture.
- **The saved confirmation is a plain notification.** **Decided 2026-11-13**
  (owner; reverses `competitor-refinements.md` WI-3).
  - The own-entry save confirmation is a green notification — "Saved. SoarScore
    has it. Its result is below." — with no actions of its own; the engine's
    result follows straight on.
  - It dropped the **Next entry** link to the next unrecorded task-round and the
    **Back to your entries** link. Returning to the list is already the header's
    "← Your entries", and stepping on is the round nav's "Next round" in draw
    order, so the two buttons were a second way to the same places — clutter on
    the pilot's phone.
  - `nextPendingAfter` and its unit tests went with it.
  - Reopen if a pilot reports the extra tap to leave the entry after a save.
- **An organiser who also competes keeps the organiser frame.** **Decided
  2026-11-11** (`competitor-shell.md`).
  - `ownFirst` excludes organisers, so an organiser-competitor does not get
    the competitor bottom-tab frame; they land on the competition list and
    reach their own entries through an "Enter my scores" link on the
    competition page (about two taps from the landing).
  - The alternative — admitting them to `ownFirst` — would hide Organise
    behind a URL on the phone of a flying Contest Director, worse for their
    primary job. `docs/jobs-to-be-done.md` "One person, several hats … the
    screens don't blur".
  - Reopen if a flying organiser-competitor reports the extra taps, which the
    CD's own phone frame (`director-shell-run-the-day.md`) may then solve.
- **The finalise dialog keeps "Complete all rounds".** **Decided 2026-11-11**
  (`director-shell-run-the-day.md`, raised not created).
  - The dialog (`src/organise/FinaliseCompetition.tsx`) offers one button that
    sends one `/complete-task-round` per still-open round after the engine
    refuses `finalise.notEnoughRounds`/`notEnoughTasks`. Law 5 forbids hiding a
    batch of commands behind one button; this is the only such control left.
  - Preserved (not created) by this story, which moves it unchanged from Results
    to Close; the behaviour is what the owner has used since
    `organiser-day-board.md`. The batch is what makes "finalise a four-round
    draw without opening four rounds" one press.
  - **Owner to settle:** amend law 5 for this refusal-recovery case, or go back
    to completing round by round and make Finalise a plain retry. Left as an
    owner item on `director-shell-run-the-day.md` rather than guessed.
  - Reopen when the owner rules; either outcome is a small change.

## Delivery

- **One environment, no deploy formality.** **Decided 2026-10-23** (owner,
  `engineering-rigour.md` WI-2 and WI-10).
  - Fly's `soarscore-ui` and the Auth0 `dev-…` tenant are the only
    environment, and every push to `main` deploys to it.
  - No GitHub Environment or required reviewers on the deploy job. (Private
    repos get environments only on paid GitHub plans in any case.)
  - No Auth0 configuration as code: the tenant is set up by hand.
  - No review gate before a deploy (branch protection, PRs per story) and no
    shipping of the CI-built image (Fly rebuilds it remotely). Review is
    `ui-reviewer` plus the pre-push gate (CLAUDE.md "Definition of done").
  - Reopen when a separate production environment is set up. That is when a
    gated deploy and a reproducible tenant (Terraform provider or deploy CLI:
    origins, refresh-token rotation and lifetimes, MFA for organisers) start
    to pay, along with a review gate and deploying the CI-built image.
- **No client error reporting.** **Decided 2026-10-23** (owner,
  `engineering-rigour.md` WI-9).
  - A hosted service such as Sentry would be a second server the browser
    talks to, against law 2 and LADR-0001. It would also need a CSP change and
    a privacy check on what leaves the phone.
  - Field problems reach the owner by word of mouth. The build id shown in
    the person menu lets a report name the version.
  - Reopen before larger events, or if word of mouth starts missing problems.
    Options then: an amended law 2 with a hosted service, or a client-error
    endpoint in the engine (an `ss_` story), which keeps the engine the only
    server.
- **No bypass of the e2e gate on deploys.** **Decided 2026-10-27** (owner chose
  engine `master` HEAD; `e2e-against-the-real-engine.md` WI-3).
  - A deploy waits on the `e2e` job, which runs against SoarScore2's `master`
    HEAD. So an engine commit that breaks the suite blocks every UI deploy,
    hotfixes included, until the engine or the UI is fixed.
  - There is no "deploy anyway" switch (such as a `workflow_dispatch` input
    that skips e2e): with one environment and one owner of both repos, fixing
    forward is quick, and a switch would be the easy way round a real break.
  - Reopen when a red engine `master` first holds up a UI fix that couldn't
    wait. Options then: a dispatch input that skips e2e, or pinning the engine
    commit for the e2e job.
- **The e2e coverage report doesn't fail the run on a gap.** **Decided
  2026-12-18** (`e2e-foundations.md` WI-6).
  - It lists the engine paths `src/` uses and the routes in `src/router.tsx`
    that the run never reached, and only prints them. Most of the list is
    jobs with no journey yet (the `e2e-` backlog stories), so failing on it
    now would be red from the first run.
  - Reopen once those journeys are in: a command or route that no journey
    reaches could then fail the run, with an allow-list for the few that
    can't be driven.

## Code

- **No `exactOptionalPropertyTypes`.** **Decided 2026-10-23**
  (`engineering-rigour.md` WI-5).
  - Measured at that date with `noUncheckedIndexedAccess` already on, it
    raised 60 errors, 35 of them outside tests.
  - About half of those 35 are against other people's types, not ours:
    Mantine props, TanStack Query's `refetchInterval`, TanStack Router's
    `createRouter`, openapi-fetch's `ClientOptions`, and the generated
    schema's optional id `value`. They declare `prop?: T` without
    `| undefined`, so passing a maybe-undefined value would need a
    conditional spread (`...(x !== undefined && { x })`) at each call site,
    which reads worse than what it replaces.
  - What it guards against, a key present but `undefined` where it should be
    absent, matters little here: request bodies go through `JSON.stringify`,
    which drops `undefined` keys, so the engine sees the same thing either
    way.
  - Reopen if the libraries' types add `| undefined` to their optional props,
    or if a bug turns up that the setting would have caught.

## Results

- **No round-score columns on the Results standings, and no separate competitor
  standings page.** **Decided 2026-12-14** (owner).
  - The Standings tab opens the Results page; `/standings` redirects there.
    Round scores are read in the Detailed view only.
  - This supersedes `results-standings-round-scores.md` and
    `standings-round-columns-phone.md` (completed; left as history) and the
    competitor's pinned-bar standings page of
    `competitor-draw-and-standings.md`.
  - Competitors lose, with the page: the pinned "You: 3rd of 12 · total" bar,
    the jump to their own row on opening, and the Individual/Teams toggle for
    their own team. Results now opens at the top of the field, with their row
    highlighted and "(you)" marked; the Teams table is still on the page.
  - Reopen if viewers ask for round scores without leaving the standings.
