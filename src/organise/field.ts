import type { Schema } from '../api/client'

type Competition = Schema<'Competition'>

/**
 * Whether registration has closed. It mirrors the engine: the field freezes
 * once any phase's draw is accepted (SoarScore2 Competition.cs,
 * `competition.field.frozen`). Withdrawing never closes.
 */
export function isFieldFrozen(competition: Competition): boolean {
  return competition.phases.some((phase) => phase.draw.status === 'accepted')
}
