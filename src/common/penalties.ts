// The class's penalties as the organiser can record them
// (organiser-day-board.md WI-3, WI-4): which ones, and with which scopes.
// Everything comes from the adopted class definition (law 4); what a penalty
// costs is the engine's (law 3).

import type { Schema } from '../api/client'
import { formatScore } from '../shell/formatScore'
import { metricName } from './metricDisplay'

type PenaltyDefinition = Schema<'PenaltyDefinition'>
export type PenaltyScope = Schema<'PenaltyScope'>

/** A penalty the organiser can record, with the scopes it may take here. */
export interface PenaltyChoice {
  infractionType: string
  scopes: PenaltyScope[]
}

/**
 * The class's penalties that can be recorded where only `here` scopes are
 * taken (an entry takes Flight and Entry; a competitor TaskRound and
 * Competition), each with the scopes its definition permits among them. A
 * definition that names no scopes permits any.
 */
export function penaltyChoices(
  definitions: readonly PenaltyDefinition[],
  here: readonly PenaltyScope[],
): PenaltyChoice[] {
  return definitions
    .map((definition) => ({
      infractionType: definition.infractionType,
      scopes: here.filter((scope) => definition.permittedScopes?.includes(scope) ?? true),
    }))
    .filter((choice) => choice.scopes.length > 0)
}

/**
 * A penalty's scope as the engine names it. The entry command carries no
 * flight, so "Flight" is said as the engine says it, without naming one.
 */
export function scopeText(scope: PenaltyScope): string {
  return scope === 'TaskRound' ? 'Task-round' : scope
}

/**
 * A penalty as people read it: the class's infraction type split into words,
 * as metric names are ("wrongLaunchDirection" reads "Wrong launch
 * direction"). Display only; the command carries the type as the class names it.
 */
export function penaltyName(infractionType: string): string {
  return metricName(infractionType)
}

/**
 * The effects a Contest Director can choose for a discretionary penalty
 * (discretionary-penalties.md WI-2), in the engine's `PenaltyEffect` words.
 * "ZeroFlight" is left out: the engine always refuses it for a ruling against
 * a competitor (`recordDiscretionaryPenalty.zeroFlightRefused`).
 */
export const DISCRETIONARY_EFFECTS: { value: Schema<'PenaltyEffect'>; label: string }[] = [
  { value: 'DeductPoints', label: 'Deduct points' },
  { value: 'ZeroTask', label: 'Zero the task' },
  { value: 'ZeroRound', label: 'Zero the round' },
  { value: 'Disqualify', label: 'Disqualify' },
]

/** A penalty's effect in words, from the class definition: "−30", "Zero round". Display only. */
export function effectText(effect: Schema<'PenaltyEffectSpec'>): string | null {
  switch (effect.effect) {
    case 'DeductPoints':
      return effect.points === null || effect.points === undefined ? null : `−${formatScore(effect.points)}`
    case 'ZeroFlight':
      return 'Zero flight'
    case 'ZeroRound':
      return 'Zero round'
    case 'ZeroTask':
      return 'Zero task'
    case 'Disqualify':
      return 'Disqualified'
    default:
      return null
  }
}
