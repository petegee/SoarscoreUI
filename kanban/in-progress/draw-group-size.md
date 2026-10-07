# Story — Draw group size (Organise)

**Status:** In progress — built and verified, awaiting review · **Raised:** 2026-10-07 (engine hand-over: organiser-defined group sizes)

## What

- **Ask for a group size** on the draw form (`targetGroupSize` on `/draw-phase`):
  - group-scored classes prefill the class minimum (literal or bound parameter);
  - individually-scored classes offer an opt-in "Fly in smaller groups" split;
  - a live preview shows the resulting shape ("2 groups: 5 + 4").
- **Review and decide** with the existing screens: breach warnings stay amber
  and are named again at accept time; operational notes (flying order only,
  larger-than-field) are blue information.
- **No class-specific logic** (law 4): everything comes from the adopted
  definition's `tasks[].group` (`NumberOrParam` literal vs `{"param": name}`,
  `minEnforcement`) plus the competition's bindings.

## Why it matters

Small NZ fields drew whole-field groups with no organiser control; the engine
now derives the group count from one requested size (`max(1, floor(N / Y))`).
The UI is the only way an organiser reaches it.

## Before starting

- Engine contract: SoarScore2 `Competition.cs` `DrawPhase` / `ResolveSchedule`
  (target sizes, SHALL-refuse vs SHOULD-warn, operational splits).
- Depends on `draw-review.md` (the form, warnings from the phase, accept/reject).
- `/prescribe-draw` import stays in `backlog/draw-import.md` — untouched.

## Plan, as built

- **WI-1, derivation** (`src/organise/draw.ts`): `groupSizeInfo()` (eligible
  field, minimum, enforcement, individual-scoring, param name, prefill) and
  `previewGroupSizes()` / `describeGroupSizes()` (pure preview; the engine
  decides).
- **WI-2, the form** (`MakeDrawForm.tsx`): size input with class-minimum
  description, opt-in checkbox for individual scoring, cleared input omits the
  knob (previous behaviour); one Draw sends one `/draw-phase` (law 5) via
  `useDrawPhase()` (`queries.ts`), which only includes `targetGroupSize` when
  set.
- **WI-3, refusals and warnings**: `explainCommand.ts` covers
  `targetGroupSizeInvalid`, `groupBelowClassMinimum`, `fieldTooSmall`;
  `DrawPage.tsx` splits phase warnings (amber breaches, blue operational, by
  code suffix); `DrawDecision.tsx` names carried warnings in the accept
  confirmation.
- **WI-4, fake and tests** (`fakeEngine.ts`, `draw.test.tsx`): the fake shapes
  groups and refuses/warns per the contract; 7 new tests (prefill + preview +
  body, SHALL refusal, SHOULD warn-through + accept note, opt-in split + blue
  info, param prefill / unbound prompt, preview arithmetic).
- **WI-5, generated client**: `src/api/schema.d.ts` regenerated from the local
  engine at SoarScore2 `19a6f96` (adds `targetGroupSize`; also picks up the
  newer `/tapes` reads the in-progress parameters story needs).

## Verification

- `npm test`: 151 pass (19 in `draw.test.tsx`).
- `npm run lint`, `npm run build`: clean; Draw chunk 46.9 kB (was 47).
- Against a local engine at `19a6f96`: ALES123 9 pilots Y=4 → 5+4 with
  `operationalGroups`; F3K 12 pilots Y=6 → 2×6 clean; Y=3 → refused
  `groupBelowClassMinimum`; F3J 12 pilots Y=4 → 3×4 with the SHOULD warning;
  omitted → previous behaviour (bare value, same shape).
- Not done: a 375 px browser pass of the new controls.

## Follow-up — even-split suggestion (2026-10-07)

Owner report: 11 pilots at size 4 drew 6 + 5 ("two groups of 6") — correct per
the floor rule, but surprising. The preview told the truth without helping.
`draw.ts` gains `suggestEvenSize()`: the nearest smaller size landing no group
bigger than requested (11 @4 → "3 would give 3 groups: 4 + 4 + 3"), silent
where the request already lands evenly or a SHALL minimum forbids going lower.
Shown under the preview via `ShapePreview` (`MakeDrawForm.tsx`); covered in
`draw.test.tsx` (helper cases + the rendered line).
