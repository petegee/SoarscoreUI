// Where a task-round sits in the competition's draw, and how people name it.
// Pure functions over the engine's /competition record, shared by the Score
// and Results areas (score-capture.md WI-3; engineering-rigour.md WI-3).
// Everything that varies by class comes from the adopted class definition
// (law 4).

import type { Schema } from '../api/client'

type Competition = Schema<'Competition'>
export type TaskDefinition = Schema<'TaskDefinition'>

/** Where a task-round sits. Phase is 0-based; round and task-round are 1-based. */
export interface TaskRoundRef {
  competitionId: string
  phaseOrdinal: number
  roundOrdinal: number
  taskRoundOrdinal: number
}

/** A route's ordinal, or `undefined` when it isn't a whole number from `min`. */
export function ordinal(text: string, min: number): number | undefined {
  if (!/^\d+$/.test(text)) return undefined
  const value = Number(text)
  return value >= min ? value : undefined
}

/** "1" to `count`, for choosing a place or position: input choices, never a score (law 3). */
export function ordinalsTo(count: number): string[] {
  return Array.from({ length: count }, (_, index) => String(index + 1))
}

/** A task-round of the competition's live draw, with its round. */
export interface DrawnTaskRound {
  ref: TaskRoundRef
  taskRound: Schema<'TaskRound'>
  /** Whether its round has more than one task-round, so labels name the task-round too. */
  multiTask: boolean
}

/** Every task-round drawn, round by round, in the engine's order. */
export function drawnTaskRounds(competition: Competition): DrawnTaskRound[] {
  return competition.phases.flatMap((phase) =>
    phase.rounds.flatMap((round) =>
      round.taskRounds.map((taskRound) => ({
        ref: {
          competitionId: competition.id.value ?? '',
          phaseOrdinal: phase.ordinal,
          roundOrdinal: round.ordinal,
          taskRoundOrdinal: taskRound.ordinal,
        },
        taskRound,
        multiTask: round.taskRounds.length > 1,
      })),
    ),
  )
}

export function findTaskRound(competition: Competition, ref: TaskRoundRef): DrawnTaskRound | undefined {
  return drawnTaskRounds(competition).find(
    (drawn) =>
      drawn.ref.phaseOrdinal === ref.phaseOrdinal &&
      drawn.ref.roundOrdinal === ref.roundOrdinal &&
      drawn.ref.taskRoundOrdinal === ref.taskRoundOrdinal,
  )
}

/** The drawn task-rounds either side of the given one, in the engine's order, for stepping between rounds. */
export function neighbours(
  competition: Competition,
  ref: TaskRoundRef,
): { previous: DrawnTaskRound | undefined; next: DrawnTaskRound | undefined } {
  const all = drawnTaskRounds(competition)
  const index = all.findIndex(
    (drawn) =>
      drawn.ref.phaseOrdinal === ref.phaseOrdinal &&
      drawn.ref.roundOrdinal === ref.roundOrdinal &&
      drawn.ref.taskRoundOrdinal === ref.taskRoundOrdinal,
  )
  if (index === -1) return { previous: undefined, next: undefined }
  return { previous: all[index - 1], next: all[index + 1] }
}

/** Whether the phase holding the task-round has an accepted draw: entries open only then. */
export function drawAccepted(competition: Competition, phaseOrdinal: number): boolean {
  return competition.phases.find((phase) => phase.ordinal === phaseOrdinal)?.draw.status === 'accepted'
}

/**
 * The task a task-round flies, found by its code across every phase the class
 * defines, as the engine finds it (Competition.cs `OpenEntry`): the draw's
 * phase ordinals and the rulebook's are unrelated.
 */
export function taskDefinition(competition: Competition, taskRef: string): TaskDefinition | undefined {
  for (const phase of competition.adoptedRules.definition.phases) {
    const task = phase.tasks.find((t) => t.code === taskRef)
    if (task) return task
  }
  return undefined
}

/**
 * "Round 2 - Duration". Only where two task-rounds of one round fly the same
 * task is the task-round named too: "Round 2 - Duration (task 2)".
 */
export function roundLabel(
  competition: Competition,
  roundOrdinal: number,
  taskRound: Pick<Schema<'TaskRound'>, 'ordinal' | 'taskRef'>,
  roundTaskRounds: readonly Pick<Schema<'TaskRound'>, 'ordinal' | 'taskRef'>[],
): string {
  const task = taskDefinition(competition, taskRound.taskRef)
  const name = task ? task.name : taskRound.taskRef
  const clash = roundTaskRounds.some((t) => t.ordinal !== taskRound.ordinal && t.taskRef === taskRound.taskRef)
  return `Round ${roundOrdinal} - ${name}${clash ? ` (task ${taskRound.ordinal})` : ''}`
}

/** The task-rounds of the round a ref names, or none if the draw doesn't have it. */
function roundTaskRoundsOf(competition: Competition, ref: TaskRoundRef): Schema<'TaskRound'>[] {
  return (
    competition.phases.find((p) => p.ordinal === ref.phaseOrdinal)?.rounds.find((r) => r.ordinal === ref.roundOrdinal)
      ?.taskRounds ?? []
  )
}

export function taskRoundLabel(competition: Competition, drawn: DrawnTaskRound): string {
  const siblings = roundTaskRoundsOf(competition, drawn.ref)
  return roundLabel(
    competition,
    drawn.ref.roundOrdinal,
    drawn.taskRound,
    siblings.length ? siblings : [drawn.taskRound],
  )
}

/** The label of the task-round a ref names in the live draw, or undefined when the draw doesn't have it. */
export function taskRoundLabelAt(competition: Competition, ref: TaskRoundRef): string | undefined {
  const drawn = findTaskRound(competition, ref)
  return drawn ? taskRoundLabel(competition, drawn) : undefined
}

/** A closed task-round takes no new entries (`openEntry.taskRoundClosed`). */
export function isClosed(taskRound: Schema<'TaskRound'>): boolean {
  return taskRound.state === 'Complete' || taskRound.state === 'Annulled'
}

/** Every drawn task-round is closed (complete or annulled): nothing more is expected. */
export function allRoundsClosed(competition: Competition): boolean {
  const drawn = drawnTaskRounds(competition)
  return drawn.length > 0 && drawn.every((d) => isClosed(d.taskRound))
}

/** The drawn group the competitor flies in, if any. */
export function groupOf(taskRound: Schema<'TaskRound'>, competitorId: string): Schema<'Group'> | undefined {
  return taskRound.groups.find((group) => group.competitorRefs.some((ref) => ref.value === competitorId))
}

/**
 * The pilot's next task-round in draw order holding them, after `at`
 * (capture-policy-modes.md WI-4). Own-entry navigation: a
 * pilot entering their own score goes to their own next group, not the
 * round's next unrecorded pilot. Draw order only — recording state is not
 * consulted, so an already-recorded next group still offers corrections.
 */
export function nextOwnTaskRound(
  competition: Competition,
  at: TaskRoundRef,
  competitorId: string,
): TaskRoundRef | undefined {
  const rounds = drawnTaskRounds(competition)
  const here = rounds.findIndex(
    (drawn) =>
      drawn.ref.phaseOrdinal === at.phaseOrdinal &&
      drawn.ref.roundOrdinal === at.roundOrdinal &&
      drawn.ref.taskRoundOrdinal === at.taskRoundOrdinal,
  )
  return rounds.slice(here + 1).find((drawn) => groupOf(drawn.taskRound, competitorId) !== undefined)?.ref
}

/**
 * The pilot's previous task-round in draw order holding them, before `at`.
 * The mirror of `nextOwnTaskRound`, for the own-entry Previous button: draw
 * order only, so a pilot can step back to correct an earlier group without
 * returning to the round list.
 */
export function prevOwnTaskRound(
  competition: Competition,
  at: TaskRoundRef,
  competitorId: string,
): TaskRoundRef | undefined {
  const rounds = drawnTaskRounds(competition)
  const here = rounds.findIndex(
    (drawn) =>
      drawn.ref.phaseOrdinal === at.phaseOrdinal &&
      drawn.ref.roundOrdinal === at.roundOrdinal &&
      drawn.ref.taskRoundOrdinal === at.taskRoundOrdinal,
  )
  if (here < 0) return undefined
  return rounds
    .slice(0, here)
    .reverse()
    .find((drawn) => groupOf(drawn.taskRound, competitorId) !== undefined)?.ref
}
