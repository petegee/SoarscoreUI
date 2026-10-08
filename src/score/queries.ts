// Reads and commands for entering scores (kanban/in-progress/score-capture.md
// WI-1). Every read here is open to any signed-in caller, so a scorer who
// isn't an organiser can use them all. `/competition` is read per screen and
// never polled; the recording view is the live one.

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Schema } from '../api/client'
import { useEngine } from '../api/engine'
import {
  findOriginalEntry,
  saveFlights,
  type AlreadyRecorded,
  type Journal,
  type PlannedFlight,
  type SaveTarget,
  type TaskRoundRef,
} from './capture'

const ref = (r: TaskRoundRef) => [r.competitionId, r.phaseOrdinal, r.roundOrdinal, r.taskRoundOrdinal] as const

export const scoreKeys = {
  recording: (r: TaskRoundRef) => ['task-round-recording', ...ref(r)] as const,
  entries: (r: TaskRoundRef) => ['entries', ...ref(r)] as const,
  entry: (r: TaskRoundRef, competitorId: string) => ['entries', ...ref(r), competitorId] as const,
  entryView: (entryId: string) => ['entry', entryId] as const,
  result: (r: TaskRoundRef, groupId: string) => ['task-round-result', ...ref(r), groupId] as const,
}

const recordingQuery = (engine: ReturnType<typeof useEngine>, r: TaskRoundRef, poll?: number) => ({
  queryKey: scoreKeys.recording(r),
  queryFn: () =>
    engine.query('/task-round-recording', {
      CompetitionRef: r.competitionId,
      PhaseOrdinal: r.phaseOrdinal,
      RoundOrdinal: r.roundOrdinal,
      TaskRoundOrdinal: r.taskRoundOrdinal,
    }),
  refetchInterval: poll,
})

/** Who is recorded in one task-round, and what is missing. Polled when `poll` (ms) is given. */
export function useRecording(r: TaskRoundRef, poll?: number) {
  const engine = useEngine()
  return useQuery(recordingQuery(engine, r, poll))
}

/** The recording view of several task-rounds at once, for the task-round list. */
export function useRecordings(refs: TaskRoundRef[], poll?: number) {
  const engine = useEngine()
  return useQueries({ queries: refs.map((r) => recordingQuery(engine, r, poll)) })
}

/** The competitor's `Original` entry in the task-round, if there is exactly one. */
export function useOriginalEntry(r: TaskRoundRef, competitorId: string, enabled: boolean) {
  const engine = useEngine()
  return useQuery({
    queryKey: scoreKeys.entry(r, competitorId),
    queryFn: async () => (await findOriginalEntry(engine, { ...r, competitorId })) ?? null,
    enabled,
  })
}

/** One entry's flights and measurements as SoarScore holds them, for showing what is recorded. */
export function useEntryView(entryId: string | undefined, enabled: boolean) {
  const engine = useEngine()
  return useQuery({
    queryKey: scoreKeys.entryView(entryId ?? ''),
    queryFn: () => engine.query('/entry', { Id: entryId! }),
    enabled: enabled && entryId !== undefined,
  })
}

/** Every entry opened in one task-round, polled while its page is open. */
export function useTaskRoundEntries(r: TaskRoundRef, poll?: number) {
  const engine = useEngine()
  return useQuery({
    queryKey: scoreKeys.entries(r),
    queryFn: () =>
      engine.query('/entries', {
        CompetitionRef: r.competitionId,
        PhaseOrdinal: r.phaseOrdinal,
        RoundOrdinal: r.roundOrdinal,
        TaskRoundOrdinal: r.taskRoundOrdinal,
      }),
    refetchInterval: poll,
  })
}

/** Each entry's flights and measurements, for showing what has been entered. */
export function useEntryViews(entryIds: string[], poll?: number) {
  const engine = useEngine()
  return useQueries({
    queries: entryIds.map((id) => ({
      queryKey: scoreKeys.entryView(id),
      queryFn: () => engine.query('/entry', { Id: id }),
      refetchInterval: poll,
    })),
  })
}

/** The engine's scores for one group of a task-round. */
export function useGroupResult(r: TaskRoundRef, groupId: string, enabled: boolean) {
  const engine = useEngine()
  return useQuery({
    queryKey: scoreKeys.result(r, groupId),
    queryFn: () =>
      engine.query('/task-round-result', {
        CompetitionRef: r.competitionId,
        PhaseOrdinal: r.phaseOrdinal,
        RoundOrdinal: r.roundOrdinal,
        TaskRoundOrdinal: r.taskRoundOrdinal,
        GroupRef: groupId,
      }),
    enabled,
    retry: false,
  })
}

/**
 * Re-reads everything a capture touches: the task-round's recording, the
 * pilot's entry and its recorded values, and the group's result (law 7). Run
 * whether the command succeeded or not: a failure part-way still changed
 * something.
 */
function useRefetchCapture() {
  const queryClient = useQueryClient()
  return (target: SaveTarget) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: scoreKeys.recording(target) }),
      queryClient.invalidateQueries({ queryKey: scoreKeys.entry(target, target.competitorId) }),
      ...(target.entryId
        ? [queryClient.invalidateQueries({ queryKey: scoreKeys.entryView(target.entryId) })]
        : []),
      queryClient.invalidateQueries({ queryKey: scoreKeys.result(target, target.groupId) }),
    ])
}

/** Records flights with the capture composite (WI-6). Resolves to what was already recorded. */
export function useSaveFlights() {
  const engine = useEngine()
  const refetch = useRefetchCapture()
  return useMutation({
    mutationFn: (args: {
      target: SaveTarget
      flights: PlannedFlight[]
      journal: Journal
      record: (journal: Journal) => void
    }): Promise<AlreadyRecorded[]> => saveFlights(engine, args.target, args.flights, args.journal, args.record),
    onSettled: (_data, _error, args) => refetch(args.target),
  })
}

/** Corrects one recorded value: one `amend-measurement` (WI-9). */
export function useAmendMeasurement() {
  const engine = useEngine()
  const refetch = useRefetchCapture()
  return useMutation({
    mutationFn: ({ body }: { target: SaveTarget; body: Schema<'AmendMeasurement'> }) =>
      engine.command('/amend-measurement', body),
    onSettled: (_data, _error, { target }) => refetch(target),
  })
}
