// The reads behind the capture form, extracted from `PilotPage`'s
// `PilotLoaded` so the Score route and the competitor's own-entry route share
// them (competitor-shell.md WI-7). Kept out of `EntryCapture.tsx` so that file
// exports only components (React Fast Refresh).
//
// The competition, the roster and the recording view load first; then the
// pilot's entry, its recorded values and the task-round's entries.

import type { UseQueryResult } from '@tanstack/react-query'
import type { Schema } from '../api/client'
import { useCompetitionRecord, useRecording, useRoster } from '../common/queries'
import {
  drawAccepted,
  findTaskRound,
  groupOf,
  isClosed,
  taskDefinition,
  type DrawnTaskRound,
  type TaskDefinition,
  type TaskRoundRef,
} from '../common/taskRounds'
import type { SaveTarget } from './capture'
import { useTaskRoundEntries } from '../common/queries'
import { useEntryView, useGroupResult, useOriginalEntry } from './queries'
import { captureRefusal, gapsOf, pilotStatus, type PilotStatus } from './status'

type Recording = Schema<'TaskRoundRecordingView'>

/** The reads behind the capture form, resolved or loading. */
export type EntryReads =
  | { state: 'loading' }
  | { state: 'failed'; error: unknown; refetch: () => void }
  | { state: 'missing' }
  | { state: 'ready'; data: EntryData }

export interface EntryData {
  competition: Schema<'Competition'>
  drawn: DrawnTaskRound
  task: TaskDefinition
  group: Schema<'Group'>
  pilot: Schema<'CompetitionRosterEntry'>
  recording: Recording
  status: PilotStatus
  spot: number | undefined
  gaps: Schema<'EntryGapsView'>[]
  /** The engine already holds an entry for the pilot. */
  mayHaveEntry: boolean
  /** The pilot's `Original` entry, found through `/entries`. */
  entry: UseQueryResult<string | null>
  entryId: string | undefined
  entryView: UseQueryResult<Schema<'EntryView'>>
  /** Every entry opened in the task-round (the score route's reflights read this). */
  entries: UseQueryResult<Schema<'EntryView'>[]>
  knownSequences: number[]
  /** Why a new entry can't be opened here, or `undefined`. */
  refusal: string | undefined
  target: SaveTarget
  instruments: Schema<'DeclaredInstrument'>[]
}

/** The reads `PilotLoaded` used to make, for either capture route. */
export function useEntryReads(at: TaskRoundRef, competitorId: string): EntryReads {
  const record = useCompetitionRecord(at.competitionId)
  const roster = useRoster(at.competitionId)
  const recording = useRecording(at)

  const competition = record.data?.competition
  const drawn = competition ? findTaskRound(competition, at) : undefined
  const task = competition && drawn ? taskDefinition(competition, drawn.taskRound.taskRef) : undefined
  const group = drawn ? groupOf(drawn.taskRound, competitorId) : undefined
  const pilot = roster.data?.entries.find((entry) => entry.competitorRef.value === competitorId)
  const recordingView = recording.data

  const found =
    competition !== undefined &&
    drawn !== undefined &&
    task !== undefined &&
    group !== undefined &&
    pilot !== undefined &&
    recordingView !== undefined
      ? { competition, drawn, task, group, pilot, recording: recordingView }
      : undefined

  const status = found ? pilotStatus(found.recording, competitorId) : undefined
  const gaps = found ? gapsOf(found.recording, competitorId) : []
  const entryFromGaps = gaps.length === 1 ? gaps[0]?.entryRef.value : undefined
  const mayHaveEntry = status !== undefined && status.kind !== 'notRecorded'
  const entry = useOriginalEntry(
    at,
    competitorId,
    group?.id.value ?? '',
    found !== undefined && mayHaveEntry && !entryFromGaps,
  )
  const entryId = entryFromGaps ?? (mayHaveEntry ? (entry.data ?? undefined) : undefined)
  const entryView = useEntryView(entryId, entryId !== undefined)
  const result = useGroupResult(at, found?.group.id.value ?? '', found !== undefined && entryId !== undefined)
  const entries = useTaskRoundEntries(at)

  if (record.isError) return { state: 'failed', error: record.error, refetch: () => void record.refetch() }
  if (roster.isError) return { state: 'failed', error: roster.error, refetch: () => void roster.refetch() }
  if (recording.isError) return { state: 'failed', error: recording.error, refetch: () => void recording.refetch() }
  if (record.isPending || roster.isPending || recording.isPending) return { state: 'loading' }
  if (!found || !status) return { state: 'missing' }

  const spot = found.recording.groups.flatMap((g) => g.spots).find((s) => s.competitorRef.value === competitorId)?.spot
  // Flight numbers already used come from the entry itself; the gap and result
  // views only fill in while it loads.
  const knownSequences = entryView.data
    ? entryView.data.flights.map((f) => f.sequence)
    : [
        ...gaps.flatMap((g) => g.flights.map((f) => f.sequence)),
        ...(result.data ?? []).flatMap((groupResult) =>
          groupResult.results
            .filter((r) => r.competitorRef.value === competitorId)
            .flatMap((r) => r.flights.map((f) => f.sequence)),
        ),
      ]
  const refusal = captureRefusal({
    hasEntry: entryId !== undefined,
    ambiguous:
      mayHaveEntry && !entryFromGaps && entry.isSuccess && entry.data === null && status.kind !== 'notExpected',
    withdrawn: found.pilot.withdrawn,
    drawAccepted: drawAccepted(found.competition, at.phaseOrdinal),
    closed: isClosed(found.drawn.taskRound),
    status,
  })
  const target: SaveTarget = { ...at, groupId: found.group.id.value ?? '', competitorId, entryId }

  return {
    state: 'ready',
    data: {
      ...found,
      status,
      spot,
      gaps,
      mayHaveEntry,
      entry,
      entryId,
      entryView,
      entries,
      knownSequences,
      refusal,
      target,
      instruments: found.competition.declaredInstruments?.instruments ?? [],
    },
  }
}
