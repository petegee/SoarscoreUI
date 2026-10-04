# Story — Recorded values on capture (Score)

**Status:** Complete (2026-10-04) · **Raised:** 2026-10-03 (follow-up to `score-capture.md`,
unblocked by `completed/ss_entry-measurements-read.md`)

## What

The engine now has `GET /entry`: one entry's flights and measurements, each
with its current value, its original, and its amendments. The pilot's form
uses it to:

- **Show what is recorded.**
  - Each flight lists its measurements with their current values.
  - A corrected value shows what it was, why, and who corrected it.
  - Flight numbers already used come from the entry itself, not from the gap
    and result views.
- **Correct from what is shown.** "Correct" beside a recorded value opens the
  amendment form for that flight and measurement, showing the current value.
- **Check replays against the engine.** On
  `captureMeasurement.alreadyCaptured`, read the entry:
  - adopt the capture as done when the stored value equals the one sent, or
    when this phone sent it before (the engine stores a rounded value, which
    the UI must not compute);
  - otherwise report the **stored** value, with the way to correct it. Today
    the panel shows the scorer's own typed value instead.
- **Find the live entry.** Where `/entries` lists more than one `Original`
  entry, read each with `/entry` and take the one with no `annulment`. Today
  this case is reported as ambiguous.

## Why it matters

- Scorers correct what they can see ("I typed 215, it was 512").
- A retried save is right only if the stored value is the one sent.
- Multi-flight entries need the flight numbers already used.

## Before starting

- **Needs the deployed engine to serve `/entry`.** Run
  `npm run api:generate`, then `npm run api:check`, which CI also runs. Never
  hand-write the types.
- **Read** `completed/score-capture.md`, especially WI-6 (the save journal and
  replays) and WI-9 (amendments). Then `completed/ss_entry-measurements-read.md`,
  "What shipped".
- **Discharges** the `tech-debt.md` items that cite
  `ss_entry-measurements-read.md`.
- **`docs/architecture.md` §5** says a replay is adopted "when the value is
  the same". This story makes that true, but the rounding caveat above may
  call for an owner-approved wording change there.

## What shipped

Built in `cf15e4d`; checked in a browser 2026-10-03/04 (below).

- **`GET /entry` read:** `src/score/queries.ts`. Types are generated
  (`src/api/schema.d.ts`), and CI's `api:check` passes against the deployed
  engine.
- **Recorded values:** `src/score/RecordedValues.tsx` lists each flight's
  measurements with the current value, and a corrected one with its
  original, reason and who. "Correct" opens the amendment form
  (`src/score/CaptureForm.tsx`) prefilled with that flight, measurement and
  value. Flight numbers in use come from the entry (`src/score/PilotPage.tsx`).
- **Replays:** `saveFlights` (`src/score/capture.ts`) reads `/entry` on
  `captureMeasurement.alreadyCaptured`. It adopts the capture when the stored
  value matches (kind, number or flag, instrument) or the journal shows this
  phone sent it; otherwise it reports the stored value and its history.
- **Live entry:** where `/entries` lists several `Original` entries, each is
  read with `/entry` and the one with no annulment is taken. An unreadable
  one leaves the answer ambiguous.
- **Tests:** `src/score/score.test.tsx`, backed by `/entry` in
  `src/test/fakeEngine.ts`.
- **Docs:** `docs/architecture.md` §5 now says when a replay is adopted,
  including the journal case and why (owner-approved, 2026-10-04).
- **Debt:** discharged "A replayed capture is adopted on this device's word"
  and "The Score area hasn't been checked in a browser". Raised "Engine
  scores are shown with every digit".

## Browser check (2026-10-03)

Run against the local engine (SoarScore2 `50a3e72`, mock auth) with the dev
UI at 375 × 812, signed in as Pete (Organiser). The console showed no errors,
and the page never scrolled sideways.

- **Recorded values, with history.** On Draw day, Round 1, Hemi showed each
  measurement with its current value. Flight time read "Was 498 — Mis-keyed
  by Tama."
- **Correct from what is shown.** "Correct" beside Landing distance opened
  the amendment form prefilled with flight 1, landing distance, 2.4. Submitting
  4.2 with a reason gave "Was 2.4 — Digits swapped (browser check) by Pete",
  and the engine's result re-read straight away (landing points 40 → 30).
- **Fresh capture.** Saving Ana's flight 1 (480.4 s, 62 m, 1.5 m) said
  "Saved". The recorded value came back as **480**, so the engine's rounding
  is visible: the reason replays are also adopted on this phone's journal.
- **Flight numbers from the entry.** On Hand-launch day, Hemi's entry listed
  flights 1 and 3. "Add a flight" suggested 4. A typed draft (77 s) survived
  a reload ("Unsaved entry restored"), saved, and "Last flight" then scored
  flight 4.
- **Not run:** the `alreadyCaptured` replay and multiple-`Original` paths. A browser can't
  produce those on demand; `src/score/score.test.tsx` covers them.
- **Found:** scores render with every digit (`979.1873141724479`). Logged in
  `tech-debt.md`, out of this story's scope.

### As Tama (2026-10-04)

Tama is a Competitor with no role beyond that. Same engine and UI; the
console showed no errors, and nothing scrolled sideways at 375 px.

- **What Tama is offered.** The competition list shows no Organise links.
  It shows no Score link on Roster check (organisers only) or Spring open,
  and opening Roster check's Score page by URL says "You can't enter scores
  for this competition", naming the policy.
- **Capture.** On Draw day, Round 1, Rawiri's flight 1 (455 s, 70 m, 3 m)
  saved, and the engine's result showed.
- **Correct.** Tama corrected start height 70 → 72 from the recorded value:
  "Was 70 — Read the altimeter again (browser check) by Tama", and the
  result re-read. The page offers no penalty or annul controls.
