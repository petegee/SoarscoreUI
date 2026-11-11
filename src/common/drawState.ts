// Two facts about a competition's draw that both the Organise area and the
// shell need (director-shell-run-the-day.md WI-2). They live here, in common,
// so the shell's stage marker can read them without pulling an Organise module
// into the first-load chunk; `src/organise/draw.ts` re-exports them for its
// own readers. Nothing class-specific: `phases` and `draw.status` are the
// engine's shapes (law 4).

import type { Schema } from '../api/client'

type Competition = Schema<'Competition'>
type Phase = Schema<'Phase'>

/**
 * The live phase, if one has been drawn. The engine holds at most one: a
 * rejected draw's phase is removed (SoarScore2 Competition.cs `ResolveSchedule`).
 */
export function livePhase(competition: Competition): Phase | undefined {
  return competition.phases.at(-1)
}

/** Whether the phase's draw has been accepted: entries open only then. */
export function isAccepted(phase: Phase): boolean {
  return phase.draw.status === 'accepted'
}
