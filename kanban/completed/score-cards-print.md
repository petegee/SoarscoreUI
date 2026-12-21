# Story — Printable score cards

**Status:** Done (2026-12-21; merged as PR 11) · **Raised:** 2026-12-15 (owner request; modelled on
GliderScore's pre-filled score cards, `~/source/Soarscore2/gliderscore/`)

## What

Let the Organiser/CD print a set of paper score cards: **one card per
pilot per task-round, for the whole competition**, grouped so each pilot's
cards are together. Each card carries:

- **Header:** competition name, venue and dates; pilot name and competitor
  number; phase / round / task-round, group and spot (and a reflight marker
  where the engine says it is one).
- **Brief task description:** the task's name and what the class definition
  declares about it: working time, number of flights / launches, and any
  target values per flight. No rule prose (see Before starting).
- **QR code** that opens that pilot's capture screen for that task-round
  (`/competitions/$id/score/$phase/$round/$taskRound/$competitorId`, route
  `scorePilotRoute`), so a scorer's phone goes straight to the entry.
- **Entry table:** one row per flight; one column per metric the task
  declares (unit in the heading), plus a notes/penalty column. Boxes are
  blank: a card is a place to write what was observed.

Print path: a print-styled page and `window.print()`; no PDF service, no
backend (law 2). Cards are laid out several to an A4 sheet with cut lines.
Preview on screen before printing.

Out of scope here (separate stubs if wanted): blank spare cards, GliderScore's
"books" layout, a per-pilot running score record, frequency / model-ID /
helper fields (not in the domain vocabulary; would need an engine hand-over).

## Plan

Taken into `in-progress/` 2026-12-15. `fill-open-dummy.md` is also in
progress; the two touch different files.

- **WI-1 Card model** (`src/organise/scoreCards.ts`): pure functions from the
  competition record and roster to cards, one per competitor per drawn
  task-round, grouped by competitor. Columns from metrics, rows from the flight
  rule, targets, working time with parameters resolved, entry URL.
- **WI-2 QR** (`src/organise/QrCode.tsx`): `qrcode-generator` (no
  dependencies) drawn as inline SVG. Chosen over `qrcode`, which pulled in 27
  packages.
- **WI-3 Cards page** (`src/organise/ScoreCardsPage.tsx`): organiser-only
  route `organise/cards`, "Score cards" in the director sidebar. Pick all
  pilots or one, 4 or 8 cards a sheet, preview, then print.
- **WI-4 Print styles:** landscape A4, sheets of 4 or 8 with cut lines, the
  rest of the app hidden when printing.
- **WI-5 Tests** for the model and the page; viewport and print-preview check.

**End-to-end:** none, because nothing here depends on engine behaviour the
fake can't imitate; Vitest covers the model and the page.

## Worked examples (2026-12-15)

Mock-ups were drawn from the engine's published definitions
(`SoarScore2/docs/verification/publish-f3b-body.json` and
`publish-f3k-body.json`, read-only). One rule drives both classes; nothing
branches on the class code (law 4).

- **Columns:** one per `TaskDefinition.metrics` entry, headed by its name and
  unit. `Number` metrics are write-in boxes; `Flag` metrics are a circled
  "Y / N". A metric with `declaredBeforeLaunch` (F3K task E `targetTime`) is a
  blank "Target" column to fill in before launch.
- **Rows:** from `flights` and `timing.maxLaunches`, as the capture form does.
  `last` gives 1; `exactlyN` and `bestN` give N; `all` with `maxLaunches`
  gives that many (F3K D gives 2).
- **Target column:** where `flights.targetValues` is set (F3K H 1/2/3/4 min,
  K 1:00 to 3:00 ladder), print each target against its row.
- **Task line:** task name, working time and flight count. Working time may be
  a parameter reference (F3K A, B, E, L: `workingTime.X`); print the value
  chosen for this competition, not the reference.
- **Cards per pilot:** F3B has three task-rounds per round (Duration, Distance,
  Speed, each `last`, one row), so about three times the cards of F3K, which
  has one task-round per round (task changes round to round).
- **Open-ended tasks:** F3K C (`all`, launches by parameter) and A (`last`, no
  cap) have no fixed row count; pick a sensible number of blank rows.
- **Penalties:** left off the cards. Scorers can't record them, F3K declares
  seven, and a notes line plus the "Timed by" signature line covers it
  (F3K `unsignedScoreCard` is a penalty).

## Why it matters

Serves the Organiser's prep and the Contest Director's day-of work
(`docs/jobs-to-be-done.md`, Organiser and CD personas; ids to be named when
the story is planned). Scorers time on the field with paper in sun and wind;
the QR code then gets the observation into the app on their phone (C1/C2
for the scorer) without hunting for the right entry. Laptop-first at about
1280 px for the screen that sets it up and previews.

## Before starting

- **No score arithmetic (law 3), no class logic (law 4).** Everything on the
  card comes from reads: draw and spots (`/task-round-entries`,
  `/task-round-recording`), metrics, flights and timing from
  `/class-definition` (`TaskDefinition.metrics`, `.flights`, `.timing`),
  competitor names from the field reads.
- **Row count per flight table.** `TaskDefinition.flights` is a union
  (`all`, `bestN`, `exactlyN`, `lastN`, `ladder`, `last`, `single`) and
  `timing.maxLaunches` may cap it. Reuse the capture form's rule
  (`src/score/typed.ts`, the starting-row-count helper and `maxLaunches`) so
  a card and the app agree. Decide how many blank rows an open-ended `all`
  task gets.
- **Task description is the declared facts only.** `jobs-to-be-done.md`:
  "the class definition gives a task's name, timing, flights and metrics, not
  a plain-language rule. Don't reconstruct rules from score terms." If the
  owner wants prose on the card, that is an `ss_` hand-over.
- **Penalty column.** Penalties are organiser-only in the engine (a scorer
  cannot record them). Mock-ups use a plain "Notes / penalty" line, not tick
  boxes for `penalties[].infractionType`; confirm that with the owner.
- **"Spot" wording.** The engine's spot may be a lane, launch spot or winch
  line depending on class, but the schema doesn't say which. The card prints
  "Spot n"; class-specific wording would need the class definition or an
  `ss_` hand-over.
- **Prose after the task name** (e.g. "best four flights, one per target") was
  paraphrased by hand in the mock-ups; the engine doesn't supply it. Print
  only the declared facts unless a hand-over adds prose.
- **Per-flight target times:** `targetValues` is present in the F3K
  definition for H and K, so it looks sufficient; check `targets`
  (`AnyOrder`, `InOrder`, `None`) for how to label the column.
- **QR library** is a new dependency; the owner's call. Load it with the
  print route lazily. The QR needs an absolute URL
  (`window.location.origin` plus the typed route); check sign-in preserves
  the deep link when a scorer is signed out.
- **Phase of the draw:** offer cards only once the draw is accepted (capture
  is not possible before that); say so otherwise.
- **Cross-check:** `docs/architecture.md` has no print story today; adding a
  line there needs the owner's OK (CLAUDE.md "House-keeping").
- **End-to-end:** none (decided in the Plan); Vitest covers the model and page.
- Viewport check: laptop about 1280 px for the page; 375 px must still work
  (no sideways scroll); the printed output is checked in the browser print
  preview.

## Progress (2026-12-15)

Built: WI-1 to WI-5 as above. `npm run lint`, `format:check`, `build` and
`npm test` green (984 tests); the page is its own 10.5 kB gzipped chunk.

- **Row rule.** `cardRowCount` (`scoreCards.ts`) is deliberately not
  `initialFlightCount` (`score/typed.ts`): a card also leaves room for every
  launch a best-N task allows, and resolves a launch limit bound to a
  parameter, which `typed.maxLaunches` can't. Rows are capped at `MAX_ROWS`
  (10); a 10-row card fits 4-up at about 3 mm a row, which is tight to write in.
- **Checked:** the cards' layout, 4-up and 8-up, in a browser from the real
  components' markup and `scoreCards.css` (no card overflows, 1 to 10 rows).
- **Checked in the signed-in app against the local engine** (a competition
  with an accepted draw: 9 cards, 3 sheets): real metrics and group read out
  correctly; no card overflows; at 1280 px the page doesn't scroll sideways and
  the 281 mm sheets scroll inside their own box; at 375 px the page is 375 px
  wide, the controls are all reachable and the sheets scroll inside their box.
  The print rules (`@media print`) are loaded and name elements that exist in
  the real shell. (The sheets are wider than the content area at 1280 px, so the
  preview scrolls sideways inside its box.)
- **Print to PDF** (owner, 2026-12-15, 9 cards): 3 sheets of 4, no blank
  trailing page, app chrome hidden. Found: black backgrounds weren't printed
  (white text on white), fixed with `print-color-adjust: exact`.
- **Not yet checked:** QR scannability at 17 and 22 mm; and that a signed-out
  scorer who scans a card returns to the entry after sign-in.

## Completed (2026-12-21)

Merged as PR 11; CI green. `ui-reviewer` found no law breaks. Findings, and the
two unchecked items above, are recorded in `tech-debt.md` (score-cards entries).
Nothing was added to `deferred-decisions.md`: the row cap and the unbuilt
reflight marker are debt, not decisions.
