import { useQuery } from '@tanstack/react-query'
import { useEngine } from '../api/engine'

/** Every competition, from `GET /competitions`, including each one's capture policy. */
export function useCompetitions() {
  const engine = useEngine()
  return useQuery({
    queryKey: ['competitions'],
    queryFn: () => engine.query('/competitions'),
  })
}

/** One competition, from the same cached list: no extra call. */
export function useCompetition(competitionId: string) {
  const competitions = useCompetitions()
  return {
    ...competitions,
    competition: competitions.data?.find((c) => c.id.value === competitionId),
  }
}
