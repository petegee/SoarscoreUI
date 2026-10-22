# Story — Draw group size (Organise)

**Status:** In progress — reviewed and browser-checked 2026-10-23, ready to complete on the owner's sign-off · **Raised:** 2026-10-07 (engine hand-over: organiser-defined group sizes)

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
- Not done (as built): a 375 px browser pass of the new controls.
- **375 px browser check, 2026-10-23**, as Pete against the running local
  engine (build of 2026-10-21) and the dev UI. Interacted at desktop size,
  checked layout at 375 px:
  - F3B "Breach" (12 pilots, three per-task inputs): prefilled minima and
    per-task previews; Duration 4 and Speed 4 each marked below their SHALL
    minimum, with the alert naming both. No sideways scroll; the per-task
    errors wrap inside the 160 px inputs.
  - F5J "Winter series" (single size, advisory minimum 6, no field yet): the
    new wording for a field short of an advisory minimum reads correctly. No
    sideways scroll.
  - Not covered in the browser: the individually-scored opt-in split (no
    local competition of that kind with a field and no draw). Tests cover it.

## Follow-up — even-split suggestion (2026-10-07)

Owner report: 11 pilots at size 4 drew 6 + 5 ("two groups of 6") — correct per
the floor rule, but surprising. The preview told the truth without helping.
`draw.ts` gains `suggestEvenSize()`: the nearest smaller size landing no group
bigger than requested (11 @4 → "3 would give 3 groups: 4 + 4 + 3"), silent
where the request already lands evenly or a SHALL minimum forbids going lower.
Shown under the preview via `ShapePreview` (`MakeDrawForm.tsx`); covered in
`draw.test.tsx` (helper cases + the rendered line).

## Review (2026-10-23)

`ui-reviewer` over the story's code (b6ad23f, e15ae67, and the later per-task
work in the same files). No law breaks. Findings and what was done:

- **P1, fixed.** A size larger than the field under an advisory (SHOULD)
  minimum previewed "1 group of N", but the engine keeps the class minimum as
  the shaping size and warns `fieldTooSmall` (SoarScore2
  `Competition.cs` `ResolveSchedule`). New `shapingSize()` in `draw.ts`; both
  previews in `MakeDrawForm.tsx` use it and say why. When the size is the
  minimum itself, the line says the field is short of the advisory minimum.
- **P2, fixed.** The fake drew the whole field in that case; it now shapes
  from the class minimum like the engine. Tests: a screen test that previews
  and draws 2 + 2, one for the minimum-equals-size wording, and `shapingSize`
  cases.
- **P2, recorded.** `offendingGroupField` reads the task code out of the
  refusal's `detail` to mark a per-task input. New `tech-debt.md` entry; the
  fix needs an `ss_` story for a structured subject.
- **P2, left to WI-3 of `engineering-rigour.md`.** No code cites this story,
  and the draw files cite `in-progress/draw-review.md`, which is completed.
  The new `shapingSize()` cites this story.
- **P3, fixed.** An unbound size named its parameter by wire name; it now
  uses `parameterLabel()`, like the banner.
- **P3, fixed.** The even-split hint now says when its suggestion is below an
  advisory minimum (drawn with a recorded warning). Tested.
- **P3, fixed.** `groupSizeInfo()` stopped at the first unbound parameter, so
  the enforcement could miss a later SHALL task; it now visits every task. The
  `task.group!` assertions are gone (narrowed by `flatMap`).
- **P3, fixed.** The accept confirmation counted the blue operational notes
  as warnings. It now counts and names only the breaches
  (`isOperationalNote()` in `draw.ts`, shared with `DrawPage.tsx`). Tested
  both ways.
- **P3, noted.** No commit names this story, so `git log --grep` finds none of
  its code. History; nothing to change now.

`npm run lint`, `npm run build` and `npm test` pass after the fixes.
