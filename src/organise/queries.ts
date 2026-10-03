// Reads and commands for organising a competition
// (kanban/in-progress/competition-setup.md WI-1). Each command is one
// mutation. It resolves only once everything it touched has been re-read
// from the engine (law 7), so the screen never shows a guess.

import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import type { Schema } from '../api/client'
import { useEngine } from '../api/engine'

export type PeopleCriterion = { Name: string } | { Email: string }

export const keys = {
  competitions: ['competitions'] as const,
  competition: (competitionId: string) => ['competition', competitionId] as const,
  roster: (competitionId: string) => ['competition-roster', competitionId] as const,
  people: ['people'] as const,
  peopleSearch: (criterion: PeopleCriterion) => ['people', criterion] as const,
  person: (personId: string) => ['person', personId] as const,
  classDefinitions: ['class-definitions'] as const,
}

/** The competition's full record: competitors, phases, capture policy and the rest. */
export function useCompetitionRecord(competitionId: string) {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.competition(competitionId),
    queryFn: () => engine.query('/competition', { Id: competitionId }),
  })
}

/** Competitor numbers and names, for anyone signed in. */
export function useRoster(competitionId: string) {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.roster(competitionId),
    queryFn: () => engine.query('/competition-roster', { CompetitionRef: competitionId }),
  })
}

/** People found by a name or an exact email. Organisers only; never without a criterion. */
export function usePeopleSearch(criterion: PeopleCriterion | undefined) {
  const engine = useEngine()
  return useQuery({
    queryKey: criterion ? keys.peopleSearch(criterion) : keys.people,
    queryFn: () => engine.query('/people', criterion),
    enabled: criterion !== undefined,
  })
}

/** One person's record, by id (organisers may read anyone's). */
export function usePersonRecord(personId: string) {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.person(personId),
    queryFn: () => engine.query('/person', { Id: personId }),
  })
}

/** The active class definitions. They change rarely, so they are kept for a while. */
export function useClassDefinitions() {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.classDefinitions,
    queryFn: () => engine.query('/class-definitions', { ActiveOnly: true }),
    staleTime: 5 * 60 * 1000,
  })
}

/** Re-reads the given queries, resolving once they have arrived. */
function useRefetch() {
  const queryClient = useQueryClient()
  return (...queryKeys: QueryKey[]) =>
    Promise.all(queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
}

export function useCreateCompetition() {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (body: Schema<'CreateCompetition'>) => engine.command('/create-competition', body),
    onSuccess: () => refetch(keys.competitions),
  })
}

export function useRegisterPerson() {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (body: Schema<'RegisterPerson'>) => engine.command('/register-person', body),
    onSuccess: () => refetch(keys.people),
  })
}

export function useRegisterCompetitor(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (personId: Schema<'PersonId'>) =>
      engine.command('/register-competitor', { competitionId: { value: competitionId }, personId }),
    onSuccess: () => refetch(keys.competition(competitionId), keys.roster(competitionId)),
  })
}

export function useWithdrawCompetitor(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (competitorId: Schema<'CompetitorId'>) =>
      engine.command('/withdraw-competitor', { competitionId: { value: competitionId }, competitorId }),
    onSuccess: () => refetch(keys.competition(competitionId), keys.roster(competitionId)),
  })
}

export function useConfigureCapturePolicy(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (policy: Schema<'CapturePolicy'>) =>
      engine.command('/configure-capture-policy', { competitionRef: { value: competitionId }, policy }),
    // The competition list carries the policy too: it decides who sees Score.
    onSuccess: () => refetch(keys.competition(competitionId), keys.competitions),
  })
}
