// Reads and commands for entering scores (score-capture.md
// WI-1). Every read here is open to any signed-in caller, so a scorer who
// isn't an organiser can use them all. `/competition` is read per screen and
// never polled; the recording view is the live one.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Schema } from '../api/client'
import { useEngine } from '../api/engine'
import { queryKeys, reads, resultKeys } from '../common/queries'
import { findOriginalEntry, saveFlights, type AlreadyRecorded, type Journal, type SaveTarget } from './capture'
import type { PlannedFlight } from './typed'
import type { TaskRoundRef } from '../common/taskRounds'

/** The competitor's `Original` entry in the task-round, if there is exactly one. */
export function useOriginalEntry(r: TaskRoundRef, competitorId: string, enabled: boolean) {
  const engine = useEngine()
  return useQuery({
    queryKey: queryKeys.originalEntry(r, competitorId),
    queryFn: async () => (await findOriginalEntry(engine, { ...r, competitorId })) ?? null,
    enabled,
  })
}

/** One entry's flights and measurements as SoarScore holds them, for showing what is recorded. */
export function useEntryView(entryId: string | undefined, enabled: boolean) {
  const engine = useEngine()
  return useQuery({ ...reads.entry(engine, entryId ?? ''), enabled: enabled && entryId !== undefined })
}

/** Every entry opened in one task-round with its flights and measurements, polled while its page is open. */
export function useTaskRoundEntries(r: TaskRoundRef, poll?: number) {
  const engine = useEngine()
  return useQuery({ ...reads.taskRoundEntries(engine, r), refetchInterval: poll })
}

/** The engine's scores for one group of a task-round. */
export function useGroupResult(r: TaskRoundRef, groupId: string, enabled: boolean) {
  const engine = useEngine()
  return useQuery({ ...reads.groupResult(engine, r, groupId), enabled })
}

/**
 * Re-reads everything a capture touches: the task-round's recording, the
 * pilot's entry and its recorded values, the task-round's entries, and the
 * group's result (law 7). Run
 * whether the command succeeded or not: a failure part-way still changed
 * something.
 */
function useRefetchCapture() {
  const queryClient = useQueryClient()
  return (target: SaveTarget) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.recording(target) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.originalEntry(target, target.competitorId) }),
      ...(target.entryId ? [queryClient.invalidateQueries({ queryKey: queryKeys.entry(target.entryId) })] : []),
      queryClient.invalidateQueries({ queryKey: queryKeys.taskRoundEntries(target) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.groupResult(target, target.groupId) }),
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

// The organiser's rulings on an entry (organiser-day-board.md WI-3). Each is
// one command. Annulling changes who is recorded, so it re-reads what a
// capture does; both re-read every read whose results they change (law 7).

/** Annuls one entry, with the reason and who ruled. */
export function useAnnulEntry() {
  const engine = useEngine()
  const refetch = useRefetchCapture()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ body }: { target: SaveTarget; body: Schema<'AnnulEntry'> }) => engine.command('/annul-entry', body),
    onSuccess: (_data, { target }) =>
      Promise.all([
        refetch(target),
        queryClient.invalidateQueries({ queryKey: queryKeys.entries(target) }),
        ...resultKeys(target.competitionId).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ]),
  })
}

/** Records one penalty against an entry, scoped to a flight or the entry. */
export function useRecordEntryPenalty() {
  const engine = useEngine()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ body }: { competitionId: string; body: Schema<'RecordEntryPenalty'> }) =>
      engine.command('/record-entry-penalty', body),
    onSuccess: (_data, { competitionId }) =>
      Promise.all(resultKeys(competitionId).map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  })
}
