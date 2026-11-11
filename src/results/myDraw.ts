// The person's draw as rows for the screen (competitor-draw-and-standings.md
// WI-2; docs/jobs-to-be-done.md C4, C5). One row per task-round the person is
// drawn in, in the engine's draw order, with their group, spot and group-mates
// and the engine's meeting count for each. Every value is the engine's: the row
// builder only reads the `/competition` record and the roster, and copies the
// engine's count — no arithmetic (law 3; the lint rule in eslint.config.js
// holds this folder to it).

import type { Schema } from '../api/client'
import { meetingLookup, pairKey, type PairCoOccurrence } from '../common/pairs'
import { taskSummary } from '../common/taskSummary'
import {
  drawnTaskRounds,
  groupOf,
  isClosed,
  taskDefinition,
  taskRoundLabel,
  type TaskDefinition,
  type TaskRoundRef,
} from '../common/taskRounds'

type Competition = Schema<'Competition'>
type RosterEntry = Schema<'CompetitionRosterEntry'>
type TaskRoundState = Schema<'TaskRound'>['state']

/** A group-mate of the person in one task-round, with how often the pair meets across the draw. */
export interface MyDrawMate {
  competitorId: string
  name: string
  number: number
  /** The engine's count of groups the pair shares; at least 1 for a current group-mate. */
  meetings: number
}

export interface MyDrawRow {
  ref: TaskRoundRef
  /** The drawn group's id, to match the engine's task-round result. */
  groupId: string
  label: string
  groupOrdinal: number
  /** The person's spot in the group, when `/assign-group-spots` set one. */
  spot?: number
  state: TaskRoundState
  /** Whether the task-round takes no new entry (`Complete` or `Annulled`). */
  closed: boolean
  mates: MyDrawMate[]
  task: TaskDefinition | undefined
  summary: string | undefined
}

/**
 * The person's rows: one per drawn task-round that holds them, in draw order.
 * `pairwise` is the engine's `pairwiseCoOccurrence` from `/competition`
 * (`CompetitionView`), passed in because it is not part of the `Competition`
 * record itself. A person with no entry returns `[]`.
 */
export function myDrawRows(
  competition: Competition,
  pairwise: readonly PairCoOccurrence[],
  roster: readonly RosterEntry[],
  competitorId: string,
): MyDrawRow[] {
  const byId = new Map(roster.map((entry) => [entry.competitorRef.value ?? '', entry]))
  const meetings = meetingLookup(pairwise)
  return drawnTaskRounds(competition).flatMap((drawn) => {
    const group = groupOf(drawn.taskRound, competitorId)
    if (!group) return []
    const task = taskDefinition(competition, drawn.taskRound.taskRef)
    const spot = group.spots?.find((entry) => entry.competitorRef.value === competitorId)?.spot
    const mates = group.competitorRefs
      .map((ref) => ref.value ?? '')
      .filter((id) => id !== '' && id !== competitorId)
      .map((id): MyDrawMate => {
        const entry = byId.get(id)
        return {
          competitorId: id,
          name: entry?.name ?? 'Unknown competitor',
          number: entry?.competitorNumber ?? 0,
          meetings: meetings.get(pairKey(competitorId, id)) ?? 0,
        }
      })
    const row: MyDrawRow = {
      ref: drawn.ref,
      groupId: group.id.value ?? '',
      label: taskRoundLabel(competition, drawn),
      groupOrdinal: group.ordinal,
      spot,
      state: drawn.taskRound.state,
      closed: isClosed(drawn.taskRound),
      mates,
      task,
      summary: task ? taskSummary(task, competition, drawn.ref) : undefined,
    }
    return [row]
  })
}

/** The rows with the closed ones dropped, when the person has asked to hide them. */
export function hideCompleted(rows: MyDrawRow[], hide: boolean): MyDrawRow[] {
  return hide ? rows.filter((row) => !row.closed) : rows
}
