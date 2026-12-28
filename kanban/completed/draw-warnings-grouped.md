# Story — Make repeated draw warnings readable

**Status:** Complete, built 2026-12-29 · **Raised:** 2026-12-28 (design review)

## What

Warnings of the same kind are shown together instead of as near-identical
paragraphs, on the draw review and in the accept step.

## Why it matters

Serves **O6**: the organiser reviews the draw before accepting it. A
three-round draw with small groups showed five long warnings in a narrow
column, three of them differing only in the round number.

## Before starting

- Group by the engine's warning code. Never parse or rewrite its message, and
  keep every message reachable.
- If a short summary needs the values behind a warning, that is an engine
  change (an `ss_` story).

## Plan

- **WI-1 Group by code.** `groupByCode` (`src/organise/draw.ts`): warnings of
  one code together, groups in the order each code first appears, the
  engine's order kept within a group.
- **WI-2 One list for both places.** `src/organise/WarningList.tsx`: each group
  shows its first message as the engine wrote it. The rest sit behind "Show 2
  more like this", directly under it. No wording per code, so a code the UI
  has never seen groups the same way. Used by the two alerts on the draw
  review and by the accept step.
- **WI-3 Tests.** The grouping in `draw.test.tsx`, and on the screen: a
  three-round draw below the minimum, then its accept step.

No engine change: the grouping needs only `Advisory.code`.

**End-to-end:** none, because Vitest covers the grouping and disclosure. The
draw journeys in `e2e/` still run.

## Verification (2026-12-29)

- `npm run lint`, `format:check`, `build` and `test` (1070 tests) green.
- `npm run e2e` against the real engine: 89 passed, two of them a temporary
  screenshot spec, since removed.
- Viewport check at 375 px and 1280 px, on a real three-round F5J draw of two
  pilots (six warnings, three codes): the alert and the accept step show three
  first messages with "Show 2 more like this" and "Show 1 more like this"; an
  opened group lists the rest in the engine's order; no sideways scroll. The
  blue "About these groups" alert was not on screen there; it uses the same
  list, and Vitest covers its single-message case.
- `ui-reviewer`: one P3, fixed. The two review boxes are groups, not alerts,
  so opening one does not re-announce it.
