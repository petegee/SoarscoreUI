// The competitor's own entries in one competition (competitor-shell.md WI-6):
// one row per task-round the person is drawn in, in draw order, the unrecorded
// ones first. Pure, so it is unit-tested without a browser. Draw order, never
// run order: the list says "not recorded yet", never "flying next" (law 6).

import type { Schema } from '../api/client'
import { drawnTaskRounds, groupOf, taskDefinition, type DrawnTaskRound, type TaskRoundRef } from '../common/taskRounds'
import { taskSummary } from '../common/taskSummary'
import { pilotStatus, type PilotStatus } from './status'

type Competition = Schema<'Competition'>
type Recording = Schema<'TaskRoundRecordingView'>

/** A drawn task-round the person flies in, with the group they fly it in. */
export interface OwnDrawn {
  drawn: DrawnTaskRound
  group: Schema<'Group'>
}

/** One row of the entries list: where the person stands in a task-round they are drawn in. */
export interface EnterRow {
  ref: TaskRoundRef
  drawn: DrawnTaskRound
  group: Schema<'Group'>
  spot: number | undefined
  status: PilotStatus
  summary: string
}

/** The task-rounds the person is drawn in, in the competition's draw order. */
export function ownDrawnTaskRounds(competition: Competition, competitorId: string): OwnDrawn[] {
  return drawnTaskRounds(competition).flatMap((drawn) => {
    const group = groupOf(drawn.taskRound, competitorId)
    return group ? [{ drawn, group }] : []
  })
}

/** Whether a row still wants recording: no entry, no flights, or missing values. */
export function needsRecording(status: PilotStatus): boolean {
  return status.kind === 'notRecorded' || status.kind === 'noFlights' || status.kind === 'missing'
}

/**
 * The next task-round to record after `at` in draw order, for the "Next entry"
 * action (competitor-refinements.md WI-3). When `at` isn't among the pending
 * rows (an amendment, or already recorded), it is the first pending row. Draw
 * order, never run order: "not recorded yet", never "flying next" (law 6).
 */
export function nextPendingAfter(pending: readonly EnterRow[], at: TaskRoundRef): TaskRoundRef | undefined {
  const index = pending.findIndex((row) => sameRef(row.ref, at))
  return index >= 0 ? pending[index + 1]?.ref : pending[0]?.ref
}

function sameRef(a: TaskRoundRef, b: TaskRoundRef): boolean {
  return (
    a.phaseOrdinal === b.phaseOrdinal && a.roundOrdinal === b.roundOrdinal && a.taskRoundOrdinal === b.taskRoundOrdinal
  )
}

export interface EnterRows {
  /** Not recorded yet, in draw order. */
  pending: EnterRow[]
  /** Already recorded (or not expected), in draw order. */
  recorded: EnterRow[]
}

/**
 * The person's own entries. `recordings` is aligned with the task-rounds from
 * `ownDrawnTaskRounds` (the order the reads were made); a missing recording
 * reads as not recorded yet, so every drawn entry stays reachable (law 6).
 */
export function enterRows(
  competition: Competition,
  competitorId: string,
  recordings: (Recording | undefined)[],
): EnterRows {
  const rows = ownDrawnTaskRounds(competition, competitorId).map(({ drawn, group }, index): EnterRow => {
    const recording = recordings[index]
    const status: PilotStatus = recording ? pilotStatus(recording, competitorId) : { kind: 'notRecorded' }
    const spot = recording?.groups.flatMap((g) => g.spots).find((s) => s.competitorRef.value === competitorId)?.spot
    const task = taskDefinition(competition, drawn.taskRound.taskRef)
    const summary = task ? taskSummary(task, competition, drawn.ref) : ''
    return { ref: drawn.ref, drawn, group, spot, status, summary }
  })
  return {
    pending: rows.filter((row) => needsRecording(row.status)),
    recorded: rows.filter((row) => !needsRecording(row.status)),
  }
}
