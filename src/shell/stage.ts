// Where a competition is in its life, for the header's stage marker
// (director-shell-run-the-day.md WI-2). It reads only engine state and is
// purely descriptive: it names the stage, and disables nothing (law 6). It is
// not "where the contest is at" in the flying sense: `fly` persists from draw
// acceptance to finalisation, whatever is flying (docs/jobs-to-be-done.md,
// "What the app does not know").
//
// Kept out of the Organise chunk: `livePhase`/`isAccepted` come from
// common/drawState.ts, and the finalisation check reads `scope` directly, so
// the shell's first load carries no Organise code.

import type { Schema } from '../api/client'
import { isAccepted, livePhase } from '../common/drawState'

type Competition = Schema<'Competition'>

export type Stage = 'prepare' | 'draw' | 'fly' | 'close'

/** A competition's stage from engine state: finalised, flying, drawing, or preparing. */
export function competitionStage(competition: Competition): Stage {
  if ((competition.finalisations ?? []).some((finalisation) => finalisation.scope === 'Competition')) return 'close'
  const phase = livePhase(competition)
  if (!phase) return 'prepare'
  return isAccepted(phase) ? 'fly' : 'draw'
}

/** The stage as the marker words it. */
export const STAGE_LABEL: Record<Stage, string> = {
  prepare: 'Prepare',
  draw: 'Draw',
  fly: 'Fly',
  close: 'Close',
}

/** The four steps the marker draws, in order, whatever the current stage. */
export const STAGE_STEPS: readonly Stage[] = ['prepare', 'draw', 'fly', 'close']
