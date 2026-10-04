// Reads for the Results area (kanban/in-progress/results-and-standings.md
// WI-2). Every one is open to any signed-in caller and is polled while its
// screen is open: the engine re-derives on each read, which is the designed
// pattern (integrators guide §8.3). `/competition`, the roster and the
// recording view are shared with the other areas through the query cache.

import { useMediaQuery } from '@mantine/hooks'
import { useQuery } from '@tanstack/react-query'
import { useEngine } from '../api/engine'
import { isApiError } from '../api/errors'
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
