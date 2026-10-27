// Reads for the Results area (results-and-standings.md
// WI-2). Every one is open to any signed-in caller and is polled while its
// screen is open: the engine re-derives on each read, which is the designed
// pattern (integrators guide §8.3). `/competition`, the roster and the
// recording view are shared with the other areas through the query cache.

import { useMediaQuery } from '@mantine/hooks'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEngine } from '../api/engine'
import { queryKeys, reads, resultKeys } from '../common/queries'
import type { Schema } from '../api/client'
import type { TaskRoundRef } from '../common/taskRounds'

/** Phones and laptops: within the 15–30 s the architecture allows (docs/architecture.md §7). */
export const POLL_MS = 20_000
/** A big screen showing the standings to the field. */
export const BIG_SCREEN_POLL_MS = 5_000

/** How often a results view re-reads: every 5 s on a screen at least 75em (1200 px) wide (D2). */
export function usePollInterval(): number {
  return useMediaQuery('(min-width: 75em)') ? BIG_SCREEN_POLL_MS : POLL_MS
}

/** The current standings: every competitor with a result, with the engine's placing. */
export function useStandings(competitionId: string, poll: number) {
  const engine = useEngine()
  return useQuery({ ...reads.standings(engine, competitionId), refetchInterval: poll })
}

/** Ties the class settles by flying, or by a ruling, that haven't been settled yet. */
export function usePendingTieBreaks(competitionId: string, poll: number) {
  const engine = useEngine()
  return useQuery({ ...reads.pendingTieBreaks(engine, competitionId), refetchInterval: poll })
}

/** Team standings, derived and declared. Both are null when there are none. */
export function useTeamStandings(competitionId: string, poll: number) {
  const engine = useEngine()
  return useQuery({ ...reads.teamResult(engine, competitionId), refetchInterval: poll })
}

/** Every group's results in one task-round. */
export function useTaskRoundResult(r: TaskRoundRef, poll: number) {
  const engine = useEngine()
  return useQuery({ ...reads.taskRoundResult(engine, r), refetchInterval: poll })
}

/** Every group's results in several task-rounds at once, for the detailed view: read once, never polled. */
export function useTaskRoundResults(refs: TaskRoundRef[], poll?: number) {
  const engine = useEngine()
  return useQueries({
    queries: refs.map((r) => ({ ...reads.taskRoundResult(engine, r), refetchInterval: poll })),
  })
}

/** Every entry of several task-rounds, with its flights and measurements, for the detailed view: read once. */
export function useRoundEntries(refs: TaskRoundRef[], poll?: number) {
  const engine = useEngine()
  return useQueries({
    queries: refs.map((r) => ({ ...reads.taskRoundEntries(engine, r), refetchInterval: poll })),
  })
}

/**
 * The competition's event log with payloads, once: the detailed view reads
 * penalties off it. The key carries the payload choice so it never shares a
 * cache entry with the compact history read (organise/queries.ts).
 */
export function useEventLog(competitionId: string) {
  const engine = useEngine()
  return useQuery(reads.eventLog(engine, competitionId, true))
}

// Declaring the final results (the organiser's act on the Results page).
// Finalisations live on /competition, so re-reading the competition,
// the list (its summary state follows finalisation) and the standings
// settles the screen (law 7).
export function useFinaliseCompetition(competitionId: string) {
  const engine = useEngine()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (by: string) =>
      engine.command('/finalise-competition', { competitionRef: { value: competitionId }, by }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.competition(competitionId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.competitions }),
        queryClient.invalidateQueries({ queryKey: queryKeys.standings(competitionId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.teamResult(competitionId) }),
      ]),
  })
}

// Completing one task-round (the organiser's act on a task-round's results
// page, and the bulk step behind "Complete all rounds"). The round's state
// lives on /competition, so re-reading it settles every badge (law 7).
export function useCompleteTaskRound(competitionId: string) {
  const engine = useEngine()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (target: TaskRoundRef) =>
      engine.command('/complete-task-round', {
        competitionRef: { value: competitionId },
        phaseOrdinal: target.phaseOrdinal,
        roundOrdinal: target.roundOrdinal,
        taskRoundOrdinal: target.taskRoundOrdinal,
      }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.competition(competitionId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.standings(competitionId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.teamResult(competitionId) }),
      ]),
  })
}

// Settling a pending tie (organiser-day-board.md WI-6): one command with the
// directive the engine named, the placings and the reason. The outcome is on
// the competition's record, and it changes the standings and the ties.
export function useRecordTieBreakOutcome(competitionId: string) {
  const engine = useEngine()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: Omit<Schema<'RecordTieBreakOutcome'>, 'competitionRef'>) =>
      engine.command('/record-tie-break-outcome', { competitionRef: { value: competitionId }, ...body }),
    onSuccess: () =>
      Promise.all(
        [queryKeys.competition(competitionId), ...resultKeys(competitionId)].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  })
}
