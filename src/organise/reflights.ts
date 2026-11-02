// The Contest Director's reflight facts (reflights.md WI-1 to WI-5), as pure
// functions over the engine's /competition record. Nothing here decides an
// entitlement or a score (law 3): the engine refuses what it can't accept, and
// the screen shows the refusal.

import type { Schema } from '../api/client'
import { drawnTaskRounds, type DrawnTaskRound } from '../common/taskRounds'

type Competition = Schema<'Competition'>

/** The two selections a CD can rule on. The other two are the class's own answers, not rulings. */
export const RULING_SELECTIONS = ['Replacement', 'BetterOf'] as const
export type RulingSelection = (typeof RULING_SELECTIONS)[number]

/** The selection's words for the form, as the CD reads them. */
export function rulingText(selection: RulingSelection): string {
  return selection === 'Replacement' ? 'The reflight replaces the first score' : 'The better of the two scores counts'
}

/**
 * The rounds a make-up flight may count for: earlier rounds of the same phase
 * whose task-round flies the same task. The engine refuses any other
 * (`openEntry.destinationNotEarlier`, `openEntry.destinationNotFound`).
 */
export function countsForRounds(competition: Competition, host: DrawnTaskRound): number[] {
  const rounds = drawnTaskRounds(competition)
    .filter(
      (d) =>
        d.ref.phaseOrdinal === host.ref.phaseOrdinal &&
        d.ref.roundOrdinal < host.ref.roundOrdinal &&
        d.taskRound.taskRef === host.taskRound.taskRef,
    )
    .map((d) => d.ref.roundOrdinal)
  return [...new Set(rounds)].sort((a, b) => a - b)
}

/** The pilots drawn in a task-round, in draw order, each once: the people a reflight can name. */
export function taskRoundPilots(drawn: DrawnTaskRound): string[] {
  const ids = drawn.taskRound.groups.flatMap((group) => group.competitorRefs.map((ref) => ref.value ?? ''))
  return [...new Set(ids.filter((id) => id !== ''))]
}

/** A reflight group as the engine reads it back: its id and the pilots it was appended with. */
export interface ReflightGroup {
  groupId: string
  members: string[]
}

/**
 * The reflight groups appended to a task-round, in the engine's order. The engine
 * marks them with `kind: 'Reflight'` on the group, so a reload finds them again.
 */
export function reflightGroups(drawn: DrawnTaskRound): ReflightGroup[] {
  return drawn.taskRound.groups
    .filter((group) => group.kind === 'Reflight')
    .map((group) => ({
      groupId: group.id.value ?? '',
      members: group.competitorRefs.map((ref) => ref.value ?? ''),
    }))
}

/**
 * Spots must be whole numbers from 1 to the group's size, each used once: the
 * engine's `assignSpots.spotInvalid` and `assignSpots.spotDuplicated`. A
 * message names the first problem so the form can say it before the engine does.
 */
export function spotProblem(spots: (number | undefined)[]): string | undefined {
  if (spots.some((spot) => spot === undefined)) return 'Give every pilot a spot.'
  const numbers = spots as number[]
  if (numbers.some((spot) => !Number.isInteger(spot) || spot < 1 || spot > numbers.length)) {
    return `Spots run from 1 to ${numbers.length}.`
  }
  if (new Set(numbers).size !== numbers.length) return 'Each spot can be used once.'
  return undefined
}
