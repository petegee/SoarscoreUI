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
  tapes: ['tapes'] as const,
  drawMatrix: (competitionId: string) => ['draw-matrix', competitionId] as const,
  drawDiagnostics: (competitionId: string) => ['draw-diagnostics', competitionId] as const,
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
export function useClassDefinitions() {
  const engine = useEngine()
  return useQuery({
    queryKey: keys.classDefinitions,
    queryFn: () => engine.query('/class-definitions', { ActiveOnly: true }),
    staleTime: 5 * 60 * 1000,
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
    mutationFn: ({ rounds, taskRefs, targetGroupSize }: { rounds: number; taskRefs?: string[]; targetGroupSize?: number }) =>
      engine.command('/draw-phase', {
        competitionId: { value: competitionId },
        rounds,
        taskRefs,
        ...(targetGroupSize === undefined ? {} : { targetGroupSize }),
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

// Class parameters (kanban/blocked/class-parameters-and-instruments.md
// WI-1). Re-reads the competition, whose record carries the adopted
// definition and the bindings (law 7).
export function useBindParameter(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (body: { parameterName: string; value: Schema<'MeasuredValue'>; by: string }) =>
      engine.command('/bind-parameter', {
        competitionRef: { value: competitionId },
        parameterName: body.parameterName,
        value: body.value,
        by: body.by,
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

export function useDeclareInstruments(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (body: { instruments: Schema<'DeclaredInstrument'>[]; by: string }) =>
      engine.command('/declare-instruments', {
        competitionRef: { value: competitionId },
        instruments: body.instruments,
        by: body.by,
      }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}

export function useCorrectInstrumentDeclaration(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (body: { instruments: Schema<'DeclaredInstrument'>[]; reason: string; by: string }) =>
      engine.command('/correct-instrument-declaration', {
        competitionRef: { value: competitionId },
        instruments: body.instruments,
        reason: body.reason,
        by: body.by,
      }),
    onSuccess: () => refetch(keys.competition(competitionId)),
  })
}
