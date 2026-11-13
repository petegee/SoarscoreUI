// Reads that only the Results area uses (results-and-standings.md WI-2). Every
// one is open to any signed-in caller and is polled while its screen is open:
// the engine re-derives on each read, which is the designed pattern (integrators
// guide §8.3). `/competition`, the roster and the recording view are shared
// with the other areas through the query cache.
//
// The reads Results shares with Organise now (the standings, the pending ties,
// one task-round's result, one task-round's entries, the poll interval) live in
// `src/common/queries.ts` (director-shell-run-the-day.md WI-10).

import { useQueries, useQuery } from '@tanstack/react-query'
import { useEngine } from '../api/engine'
import { reads } from '../common/queries'
import type { TaskRoundRef } from '../common/taskRounds'

/** Team standings, derived and declared. Both are null when there are none. */
export function useTeamStandings(competitionId: string, poll: number) {
  const engine = useEngine()
  return useQuery({ ...reads.teamResult(engine, competitionId), refetchInterval: poll })
}

/** Every group's results in several task-rounds at once, for the detailed view: polled while provisional, read once when finalised. */
export function useTaskRoundResults(refs: TaskRoundRef[], poll?: number) {
  const engine = useEngine()
  return useQueries({
    queries: refs.map((r) => ({ ...reads.taskRoundResult(engine, r), refetchInterval: poll })),
  })
}

/**
 * Each competitor's cumulative total through every drawn round, for the
 * detailed view's running-total column. Polled when `poll` is given (a
 * provisional competition's totals move); read once, never polled, while
 * finalised (a finalised competition never changes under it). One read covers
 * every round.
 */
export function useCompetitionProgress(competitionId: string, poll?: number) {
  const engine = useEngine()
  return useQuery({ ...reads.competitionProgress(engine, competitionId), refetchInterval: poll })
}

/** Every entry of several task-rounds, with its flights and measurements, for the detailed view: polled while provisional, read once when finalised. */
export function useRoundEntries(refs: TaskRoundRef[], poll?: number) {
  const engine = useEngine()
  return useQueries({
    queries: refs.map((r) => ({ ...reads.taskRoundEntries(engine, r), refetchInterval: poll })),
  })
}

/**
 * The competition's event log with payloads, for the detailed view to read
 * penalties off: polled when `poll` is given (a provisional competition gains
 * penalties as the day goes on), read once while finalised. The key carries the
 * payload choice so it never shares a cache entry with the compact history read
 * (organise/queries.ts).
 */
export function useEventLog(competitionId: string, poll?: number) {
  const engine = useEngine()
  return useQuery({ ...reads.eventLog(engine, competitionId, true), refetchInterval: poll })
}
