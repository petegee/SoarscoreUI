// Penalties for the detailed view, placed on their competitor and task-round
// by `/competition-penalties`, which any signed-in person may read. Display
// only: nothing here derives a score (law 3; the lint rule in eslint.config.js
// holds this folder to it).

import type { Schema } from '../api/client'
import { effectText, penaltyName } from '../common/penalties'

type PenaltyView = Schema<'CompetitionPenaltyView'>
type PenaltyDefinition = Schema<'PenaltyDefinition'>

export interface LoggedPenalty {
  competitorId: string
  phaseOrdinal: number
  roundOrdinal: number
  taskRoundOrdinal: number
  /** False for a Competition-scoped penalty, which names no task-round. */
  atRound: boolean
  /** Null for a discretionary penalty, which the class doesn't declare. */
  infractionType: string | null
  /** The Contest Director's chosen effect on a discretionary penalty (discretionary-penalties.md WI-4). */
  discretionary: { effect: Schema<'PenaltyEffect'>; points: number | null } | null
  reason: string | null
  scope: string
  by: string | null
}

/**
 * Every recorded penalty placed at its competitor and round. One with no
 * competitor id is left out rather than guessed at.
 */
export function placePenalties(penalties: readonly PenaltyView[] | undefined): LoggedPenalty[] {
  const out: LoggedPenalty[] = []
  for (const penalty of penalties ?? []) {
    const competitorId = penalty.competitorRef.value
    if (!competitorId) continue
    // Neither a class infraction nor a discretionary effect: nothing to say.
    if (penalty.infractionType === null && !penalty.effect) continue
    const at = penalty.taskRound
    out.push({
      competitorId,
      phaseOrdinal: at?.phaseOrdinal ?? 0,
      roundOrdinal: at?.roundOrdinal ?? 0,
      taskRoundOrdinal: at?.taskRoundOrdinal ?? 0,
      atRound: at !== null,
      infractionType: penalty.infractionType,
      discretionary:
        penalty.infractionType === null && penalty.effect ? { effect: penalty.effect, points: penalty.amount } : null,
      reason: penalty.reason,
      scope: penalty.scope,
      by: penalty.by,
    })
  }
  return out
}

/**
 * A penalty as people read it: "Unsafe flying (−30)", or its name alone where the class says no more.
 * A discretionary one is a conduct ruling, with the effect the Contest Director chose.
 */
export function penaltyText(
  penalty: { infractionType: string | null; discretionary?: LoggedPenalty['discretionary'] },
  definitions: Map<string, PenaltyDefinition>,
): string {
  if (penalty.infractionType === null) {
    const words = penalty.discretionary
      ? effectText({ effect: penalty.discretionary.effect, points: penalty.discretionary.points })
      : null
    return words ? `Conduct ruling (${words})` : 'Conduct ruling'
  }
  const effect = definitions.get(penalty.infractionType)?.effects[0]
  const words = effect ? effectText(effect) : null
  const name = penaltyName(penalty.infractionType)
  return words ? `${name} (${words})` : name
}
