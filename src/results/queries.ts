// Reads for the Results area (kanban/in-progress/results-and-standings.md
// WI-2). Every one is open to any signed-in caller and is polled while its
// screen is open: the engine re-derives on each read, which is the designed
// pattern (integrators guide §8.3). `/competition`, the roster and the
// recording view are shared with the other areas through the query cache.

import { useMediaQuery } from '@mantine/hooks'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEngine } from '../api/engine'
import { isApiError } from '../api/errors'
import { scoreKeys } from '../score/queries'
import type { TaskRoundRef } from '../score/capture'

/** Phones and laptops: within the 15–30 s the architecture allows (docs/architecture.md §7). */
export const POLL_MS = 20_000
/** A big screen showing the standings to the field. */
export const BIG_SCREEN_POLL_MS = 5_000

/** How often a results view re-reads: every 5 s on a screen at least 75em (1200 px) wide (D2). */
export function usePollInterval(): number {
  return useMediaQuery('(min-width: 75em)') ? BIG_SCREEN_POLL_MS : POLL_MS
}

export const resultKeys = {
  standings: (competitionId: string) => ['competition-result', competitionId] as const,
  ties: (competitionId: string) => ['competition-pending-tie-breaks', competitionId] as const,
  teams: (competitionId: string) => ['competition-team-result', competitionId] as const,
  taskRound: (r: TaskRoundRef) =>
    ['task-round-result', r.competitionId, r.phaseOrdinal, r.roundOrdinal, r.taskRoundOrdinal] as const,
}

/**
 * Retries only what might pass next time: a refusal (a 4xx, such as a score
 * read waiting on a ruling) gives the same answer until someone acts, and the
 * next poll asks again anyway.
 */
function retryUnlessRefused(failureCount: number, error: unknown): boolean {
  if (isApiError(error) && error.status >= 400 && error.status < 500) return false
  return failureCount < 3
}

/** The current standings: every competitor with a result, with the engine's placing. */
export function useStandings(competitionId: string, poll: number) {
  const engine = useEngine()
  return useQuery({
    queryKey: resultKeys.standings(competitionId),
    queryFn: () => engine.query('/competition-result', { CompetitionRef: competitionId }),
    refetchInterval: poll,
    retry: retryUnlessRefused,
  })
}

/** Ties the class settles by flying, or by a ruling, that haven't been settled yet. */
export function usePendingTieBreaks(competitionId: string, poll: number) {
  const engine = useEngine()
  return useQuery({
    queryKey: resultKeys.ties(competitionId),
    queryFn: () => engine.query('/competition-pending-tie-breaks', { CompetitionRef: competitionId }),
    refetchInterval: poll,
    retry: retryUnlessRefused,
  })
}

/** Team standings, derived and declared. Both are null when there are none. */
export function useTeamStandings(competitionId: string, poll: number) {
  const engine = useEngine()
  return useQuery({
    queryKey: resultKeys.teams(competitionId),
    queryFn: () => engine.query('/competition-team-result', { CompetitionRef: competitionId }),
    refetchInterval: poll,
    retry: retryUnlessRefused,
  })
}

/** Every group's results in one task-round. */
export function useTaskRoundResult(r: TaskRoundRef, poll: number) {
  const engine = useEngine()
  return useQuery({
    queryKey: resultKeys.taskRound(r),
    queryFn: () =>
      engine.query('/task-round-result', {
        CompetitionRef: r.competitionId,
        PhaseOrdinal: r.phaseOrdinal,
        RoundOrdinal: r.roundOrdinal,
        TaskRoundOrdinal: r.taskRoundOrdinal,
      }),
    refetchInterval: poll,
    retry: retryUnlessRefused,
  })
}

/** Every group's results in several task-rounds at once, for the detailed view: read once, never polled. */
export function useTaskRoundResults(refs: TaskRoundRef[], poll?: number) {
  const engine = useEngine()
  return useQueries({
    queries: refs.map((r) => ({
      queryKey: resultKeys.taskRound(r),
      queryFn: () =>
        engine.query('/task-round-result', {
          CompetitionRef: r.competitionId,
          PhaseOrdinal: r.phaseOrdinal,
          RoundOrdinal: r.roundOrdinal,
          TaskRoundOrdinal: r.taskRoundOrdinal,
        }),
      refetchInterval: poll,
      retry: retryUnlessRefused,
    })),
  })
}

/** The entries opened in several task-rounds at once, for the detailed view's recorded values: read once. */
export function useRoundEntries(refs: TaskRoundRef[], poll?: number) {
  const engine = useEngine()
  return useQueries({
    queries: refs.map((r) => ({
      queryKey: scoreKeys.entries(r),
      queryFn: () =>
        engine.query('/entries', {
          CompetitionRef: r.competitionId,
          PhaseOrdinal: r.phaseOrdinal,
          RoundOrdinal: r.roundOrdinal,
          TaskRoundOrdinal: r.taskRoundOrdinal,
        }),
      refetchInterval: poll,
      retry: retryUnlessRefused,
    })),
  })
}

/**
 * The competition's event log with payloads, once: the detailed view reads
 * penalties off it. The key carries the payload choice so it never shares a
 * cache entry with the compact history read (organise/queries.ts).
 */
export function useEventLog(competitionId: string) {
  const engine = useEngine()
  return useQuery({
    queryKey: ['competition-event-log', competitionId, true],
    queryFn: () => engine.query('/competition-event-log', { Id: competitionId, IncludePayload: true }),
    retry: retryUnlessRefused,
  })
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
        queryClient.invalidateQueries({ queryKey: ['competition', competitionId] }),
        queryClient.invalidateQueries({ queryKey: ['competitions'] }),
        queryClient.invalidateQueries({ queryKey: resultKeys.standings(competitionId) }),
        queryClient.invalidateQueries({ queryKey: resultKeys.teams(competitionId) }),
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
        queryClient.invalidateQueries({ queryKey: ['competition', competitionId] }),
        queryClient.invalidateQueries({ queryKey: resultKeys.standings(competitionId) }),
        queryClient.invalidateQueries({ queryKey: resultKeys.teams(competitionId) }),
      ]),
  })
}
