// Reads and commands for entering scores (score-capture.md
// WI-1). Every read here is open to any signed-in caller, so a scorer who
// isn't an organiser can use them all. `/competition` is read per screen and
// never polled; the recording view is the live one.
//
// The organiser's rulings on an entry moved to `src/organise/queries.ts`
// (director-shell-run-the-day.md WI-8), beside the task-round detail that now
// holds them. The task-round entries read is shared, and lives in
// `src/common/queries.ts`.

import { useMutation, useQuery } from '@tanstack/react-query'
import type { Schema } from '../api/client'
import { useEngine } from '../api/engine'
import { queryKeys, reads, useRefetchRuling } from '../common/queries'
import { findOriginalEntry, saveFlights, type AlreadyRecorded, type Journal, type SaveTarget } from './capture'
import type { PlannedFlight } from './typed'
import type { TaskRoundRef } from '../common/taskRounds'

/** The competitor's `Original` entry in the task-round, if there is exactly one. */
export function useOriginalEntry(r: TaskRoundRef, competitorId: string, groupId: string, enabled: boolean) {
  const engine = useEngine()
  return useQuery({
    queryKey: queryKeys.originalEntry(r, competitorId, groupId),
    queryFn: async () => (await findOriginalEntry(engine, { ...r, competitorId, groupId })) ?? null,
    enabled,
  })
}

/** One entry's flights and measurements as SoarScore holds them, for showing what is recorded. */
export function useEntryView(entryId: string | undefined, enabled: boolean) {
  const engine = useEngine()
  return useQuery({ ...reads.entry(engine, entryId ?? ''), enabled: enabled && entryId !== undefined })
}

/** The engine's scores for one group of a task-round. */
export function useGroupResult(r: TaskRoundRef, groupId: string, enabled: boolean) {
  const engine = useEngine()
  return useQuery({ ...reads.groupResult(engine, r, groupId), enabled })
}

/** Records flights with the capture composite (WI-6). Resolves to what was already recorded. */
export function useSaveFlights() {
  const engine = useEngine()
  const refetch = useRefetchRuling()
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
  const refetch = useRefetchRuling()
  return useMutation({
    mutationFn: ({ body }: { target: SaveTarget; body: Schema<'AmendMeasurement'> }) =>
      engine.command('/amend-measurement', body),
    onSettled: (_data, _error, { target }) => refetch(target),
  })
}
