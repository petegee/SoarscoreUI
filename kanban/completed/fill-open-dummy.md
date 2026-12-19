# Story — Fill an Open dummy (Run the day)

**Status:** Completed 2026-12-19 · **Raised:** 2026-11-27 (split from `draw-dummies.md`)

## What

- **Let the Contest Director fill an Open dummy** on the day, from whoever is
  free: `open-entry` with `dummyLabel` and the flyer as competitor, one action
  per dummy (law 5).
- **Show who has flown it** once filled, and clear the group's "Waiting for the
  dummy's flight" flag when the dummy is scored (the engine's `awaitingDummy`).

## Why it matters

Serves **D1** (see what's outstanding) and **D4** (enter a score for anyone):
`draw-dummies.md` lets the organiser choose Open dummies but gives the Contest
Director no way to fill one. Contest Director screens, so about 1280 px; every
screen still works at 375 px.

## Before starting

- Read `SoarScore2/kanban/completed/filler-completes-a-regular-group.md`: an
  open dummy is filled by opening an entry with a dummy label; each slot can be
  flown once, and the flight never scores for its flyer.
- Law 6: never gate on time or order; offer it whenever structurally possible.
- Find where Run the day lists outstanding work before designing; check the
  real `open-entry` refusal codes in the regenerated schema.

## Plan

**End-to-end:** new spec `e2e/dummy.spec.ts`, because the dummy's entry is
opened and scored by the real engine, which the fake only imitates: the
engine's refusals (`openEntry.dummyFlownByGroupMember`, `dummyAlreadyFlown`)
and the `awaitingDummy` flag clearing are exactly what the fake can't prove.

**What the engine gives the UI (verified 2026-11-27 against
`SoarScore2/src/Soarscore.Application/Commands/Entries/OpenEntry.cs` and
`SoarScore2/src/Soarscore.Domain/Competitions/Competition.cs` ValidateGroupMembership):**

- `open-entry` with `dummyLabel` names one of the group's dummy slots, with the
  flyer as `competitorRef`. The flyer must be **outside** the group
  (`openEntry.dummyFlownByGroupMember`), the label must exist
  (`openEntry.dummyNotInGroup`), and a slot can be flown once
  (`openEntry.dummyAlreadyFlown`). The entry's role is `Original`.
- No read says which dummy slots are flown: `EntrySummary` and `EntryView` carry
  no label. The UI derives it: a slot is **flown** when the group's score read
  has a `Valid` row with that `label` (as the engine's `awaitingDummy` reckons it); otherwise it is **open** (`Group.dummies` on the
  draw sheet, with `flyer` set for a Drawn dummy).
- A dummy entry is the flyer's **second `Original` entry in the task-round**,
  which the entry lookup could not tell from their own. WI-1 fixes that for
  existing screens.

- **WI-1 Own-entry lookup is per group.** `findOriginalEntry` and
  `useOriginalEntry` take the pilot's own group, so a pilot who also flew a
  dummy keeps a working capture page. *Done* (`capture.test.ts`).
- **WI-2 Dummies still to fly.** Derive each group's unflown slots from the
  draw sheet and the score reads (`common/dummies.ts`, with unit tests).
  *Done* (`dummies.test.ts`; a slot is flown when its row is `Valid`, as the
  engine's `awaitingDummy` reckons it, found by e2e): `dummiesToFly(groups, scored)` returns
  `{ groupKey, groupOrdinal, label, flyer }` per unflown slot.
- **WI-3 Run the day lists them.** A "Dummies to fly" section in
  `TaskRoundDetail.tsx`: group, label, and for a Drawn dummy its flyer.
  *Done* (`runDay.test.tsx`, "dummies to fly"): shown once the score read has
  loaded, so a slot never flashes as unflown; hidden when none are left.
- **WI-4 Record a dummy's flight.** One screen: the existing capture form, for
  the flyer in the dummy's group. `SaveTarget` gains `dummyLabel`; the journal
  and entry lookup key on it; the composite stays `open-entry` (with
  `dummyLabel`) → `open-flight` → `capture-measurement` (law 5). An Open dummy
  asks the Contest Director to name the flyer first, from field pilots not in
  that group; a Drawn dummy's flyer is fixed. Engine refusals are shown as
  `explainCommandFailure` words. Offered whenever structurally possible (law 6).
  *Done* (`dummy.test.tsx`, `runDay.test.tsx`): route
  `score/$phase/$round/$taskRound/dummy/$groupId/$label` (`DummyPage.tsx`),
  linked from each "Dummies to fly" row. The flyer's entry in the dummy's
  group is found with the per-group lookup (WI-1), so a half-saved dummy
  resumes on any device once the flyer is chosen.
- **WI-5 Gate.** Viewport (1280 px Run the day, 375 px both), e2e,
  `ui-reviewer`, board reconcile.
  *Done:* `e2e/dummy.spec.ts` passes on the real engine in both projects (375 px
  phone, desktop), asserting no sideways scroll on Run the day and the Dummy
  page; it also proves `dummyAlreadyFlown` and the `awaitingDummy` flag
  clearing. Finding: the engine's `awaitingDummy` counts a dummy scored only
  when its row is `Valid`, so WI-2 uses that. `ui-reviewer`: no law breaks; its
  e2e-determinism and comment findings are fixed, and the flyer-not-persisted
  note joined the tech-debt item. The 1280 px layout was checked by the no-scroll
  assertion only, not by eye.

## Scope note

The stub said "Open dummy". Recording a **Drawn** dummy's flight needs the same
`open-entry` with `dummyLabel`, so WI-3 and WI-4 cover both; only the flyer
choice differs. Without it a Drawn dummy would wait forever.
