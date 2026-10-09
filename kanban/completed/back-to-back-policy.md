# Story — Back-to-back flights policy in the UI

**Status:** Complete 2026-10-09 · **Raised:** 2026-10-09 (engine: SoarScore2 `4e8b847` back-to-back policy)

## What

Offer the organiser's back-to-back flying policy (`POST
/configure-back-to-back-policy`, `allowBackToBacks` on the competition):

- **Organise:** a "Back-to-back flights" choice on the setup page, saved by
  the page's one Save with the organiser's name (`by`); prevented until
  changed (the engine default). Frozen once a draw exists — the policy
  shapes only the next generated draw.
- **Draw form:** a read-only note naming the current policy, with a way back
  to Setup to change it. The form itself still sends one `/draw-phase`.
- **Draw review:** unavoidable-boundary warnings
  (`drawPhase.backToBackUnavoidable`) surface amber like any other breach,
  and the accept step names them again.

## Why it matters

Without this the engine's policy is unreachable: organisers cannot choose
it, and an unavoidable back-to-back would arrive as an unexplained warning.

## Before starting

- Engine contract: SoarScore2 `4e8b847` (`Competition.ConfigureBackToBackPolicy`,
  `PhaseDraw.BuildGroups(allowBackToBack)`, `drawPhase.backToBackUnavoidable`
  on the event and the synchronous advisories).
- `src/api/schema.d.ts` regenerated from a local engine at that commit
  (`ENGINE_URL=http://localhost:5001 npm run api:generate`). The deployed
  engine does not serve the endpoint yet, so `npm run api:check` drifts
  until it deploys.

## Plan, as built

- **WI-1, setup** (`BackToBackPanel.tsx`, `CompetitionSetupPage.tsx`):
  prevent/allow checkbox in the page's Save (one command per changed
  setting, law 5), attributed with `by`; frozen while a phase is live.
- **WI-2, draw form** (`MakeDrawForm.tsx`): current policy as context with a
  link to Setup; no second command path.
- **WI-3, warnings** (`DrawPage.tsx`, `explainCommand.ts`): the amber branch
  already carries unknown breach codes — name `backToBackUnavoidable` in the
  comment; `configureBackToBackPolicy.byBlank` gets the UI's own words.
- **WI-4, tests** (`fakeEngine.ts`, `organise.test.tsx`, `draw.test.tsx`):
  fake stores the policy and refuses a blank `by`; setup saves the choice,
  locks it once drawn; the draw screen shows the warning amber and the
  policy note.
