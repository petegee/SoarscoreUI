// Reads and commands for organising a competition
// (kanban/in-progress/competition-setup.md WI-1). Each command is one
// mutation. It resolves only once everything it touched has been re-read
// from the engine (law 7), so the screen never shows a guess.

import { useMutation, useQueries, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import type { Outcome, Schema } from '../api/client'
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
  tapes: ['tapes'] as const,
  drawMatrix: (competitionId: string) => ['draw-matrix', competitionId] as const,
  drawDiagnostics: (competitionId: string) => ['draw-diagnostics', competitionId] as const,
  eventLog: (competitionId: string, includePayload: boolean) =>
    ['competition-event-log', competitionId, includePayload] as const,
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

/**
 * The competition's immutable event log: the competition stream, then every
 * entry stream in contest order (kanban/in-progress/competition-event-history.md
 * WI-1). Payloads are opt-in on the engine, so the key carries the choice and
 * the previous shape stays on screen while the other arrives.
 */
export function useCompetitionEventLog(competitionId: string, includePayload: boolean) {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.eventLog(competitionId, includePayload),
    queryFn: () =>
      engine.query('/competition-event-log', { Id: competitionId, IncludePayload: includePayload }),
    // Keep the same competition's other shape while the toggle's read lands;
    // never show one competition's log under another's id.
    placeholderData: (previous) =>
      previous?.id.value?.toLowerCase() === competitionId.toLowerCase() ? previous : undefined,
  })
}

/**
 * Names for the given people, by id, for labelling who did what. Each reads
 * `/person` through the shared person cache; one the engine won't give (gone,
 * or refused) is simply absent from `names`, so the caller shows "unknown"
 * rather than an id. `settled` is true once every lookup has answered.
 */
export function usePersonNames(personIds: readonly string[]) {
  const engine = useEngine()
  const lookups = useQueries({
    queries: personIds.map((personId) => ({
      queryKey: keys.person(personId),
      queryFn: () => engine.query('/person', { Id: personId }),
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
  })
  const names = new Map<string, string>()
  personIds.forEach((personId, index) => {
    const name = lookups[index]?.data?.name
    if (name) names.set(personId, name)
  })
  return { names, settled: lookups.every((lookup) => !lookup.isPending) }
}

/** People found by a name or an exact email. Organisers only; never without a criterion. */
export function usePeopleSearch(criterion: PeopleCriterion | undefined) {
  const engine = useEngine()
  return useQuery({
    queryKey: criterion ? keys.peopleSearch(criterion) : keys.people,
    queryFn: () => engine.query('/people', criterion),
    enabled: criterion !== undefined,
    // Keep the last letters' results visible while the next ones arrive.
    placeholderData: (previous) => previous,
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
export function useClassDefinitions(options?: { enabled?: boolean }) {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.classDefinitions,
    queryFn: () => engine.query('/class-definitions', { ActiveOnly: true }),
    staleTime: 5 * 60 * 1000,
    enabled: options?.enabled ?? true,
  })
}

/**
 * How often each pair of competitors meets in the live draw, with the engine's
 * own summary figures (kanban/in-progress/draw-review.md WI-1). Read only
 * while a phase exists.
 */
export function useDrawMatrix(competitionId: string) {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.drawMatrix(competitionId),
    queryFn: () => engine.query('/draw-matrix', { CompetitionRef: competitionId }),
  })
}

/** Protected pairs the live draw puts in the same group. Read only while a phase exists and protects someone. */
export function useDrawDiagnostics(competitionId: string, enabled: boolean) {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.drawDiagnostics(competitionId),
    queryFn: () => engine.query('/draw-diagnostics', { CompetitionRef: competitionId }),
    enabled,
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

// The draw (kanban/in-progress/draw-review.md WI-1). Each re-reads the
// competition, the list (its summary state follows the draw) and the draw's
// reviews, which describe whatever phase is now live.
function drawKeys(competitionId: string): QueryKey[] {
  return [
    keys.competition(competitionId),
    keys.competitions,
    keys.drawMatrix(competitionId),
    keys.drawDiagnostics(competitionId),
  ]
}

export function useDrawPhase(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({
      rounds,
      taskRefs,
      targetGroupSize,
      targetGroupSizes,
    }: {
      rounds: number
      taskRefs?: string[]
      targetGroupSize?: number
      targetGroupSizes?: (number | null)[]
    }) =>
      engine.command('/draw-phase', {
        competitionId: { value: competitionId },
        rounds,
        taskRefs,
        ...(targetGroupSize === undefined ? {} : { targetGroupSize }),
        ...(targetGroupSizes === undefined ? {} : { targetGroupSizes }),
      }),
    onSuccess: () => refetch(...drawKeys(competitionId)),
  })
}

export function useAcceptDraw(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: () => engine.command('/accept-draw', { competitionId: { value: competitionId } }),
    onSuccess: () => refetch(...drawKeys(competitionId)),
  })
}

export function useRejectDraw(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (reason: string) =>
      engine.command('/reject-draw', { competitionRef: { value: competitionId }, reason }),
    onSuccess: () => refetch(...drawKeys(competitionId)),
  })
}

// Protection groups (kanban/completed/protection-groups.md WI-1). One
// command each (law 5), following the useRejectDraw template: the
// competitionRef id-object the protection schemas have. Membership lives in
// /competition alone, so each re-reads only that (law 7).

export function useDefineProtectionGroup(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (name: string) =>
      engine.command('/define-protection-group', { competitionRef: { value: competitionId }, name }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}

export function useAddProtectionGroupMember(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({
      competitorRef,
      groupRef,
    }: {
      competitorRef: Schema<'CompetitorId'>
      groupRef: Schema<'ProtectionGroupId'>
    }) =>
      engine.command('/add-protection-group-member', {
        competitionRef: { value: competitionId },
        competitorRef,
        groupRef,
      }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}

export function useRemoveProtectionGroupMember(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({
      competitorRef,
      groupRef,
    }: {
      competitorRef: Schema<'CompetitorId'>
      groupRef: Schema<'ProtectionGroupId'>
    }) =>
      engine.command('/remove-protection-group-member', {
        competitionRef: { value: competitionId },
        competitorRef,
        groupRef,
      }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}

// Scoring teams (kanban/in-progress/scoring-teams.md WI-1). One command
// each (law 5), following the protection-group hooks above: the
// competitionRef id-object the team schemas have. Membership and
// classification live in /competition alone, so each re-reads only that
// (law 7).

export function useDefineScoringTeam(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (name: string) =>
      engine.command('/define-scoring-team', { competitionRef: { value: competitionId }, name }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}

export function useAssignScoringTeamMembership(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({
      competitorRef,
      teamRef,
      contributes,
    }: {
      competitorRef: Schema<'CompetitorId'>
      teamRef: Schema<'ScoringTeamId'>
      contributes: boolean
    }) =>
      engine.command('/assign-scoring-team-membership', {
        competitionRef: { value: competitionId },
        competitorRef,
        teamRef,
        contributes,
      }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}

export function useClearScoringTeamMembership(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (competitorRef: Schema<'CompetitorId'>) =>
      engine.command('/clear-scoring-team-membership', {
        competitionRef: { value: competitionId },
        competitorRef,
      }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}

export function useConfigureTeamClassification(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({ enabled, by }: { enabled: boolean; by: string }) =>
      engine.command('/configure-team-classification', {
        competitionRef: { value: competitionId },
        enabled,
        by,
      }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}

// The team protection link (kanban/completed/team-protection-link.md
// WI-1): one press is one compound command (law 5), so the engine owns the
// whole top-up. The group, its memberships and the link all live in
// /competition, so it re-reads only that (law 7). It resolves with the group
// id and any warnings, so the caller can show who the engine skipped.
export function useProtectScoringTeam(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (teamRef: Schema<'ScoringTeamId'>): Promise<Outcome<Schema<'ProtectionGroupId'>>> =>
      engine.command('/protect-scoring-team', {
        competitionRef: { value: competitionId },
        teamRef,
      }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}

// Landing tapes (kanban/in-progress/class-parameters-and-instruments.md
// WI-3). The catalogue is frozen reference data, so it is kept for a while;
// declaring copies a picked scale field-for-field, then re-reads the
// competition whose record carries the declared set (law 7).
export function useTapes() {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.tapes,
    queryFn: () => engine.query('/tapes'),
    staleTime: 5 * 60 * 1000,
  })
}
