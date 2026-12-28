// Every engine read, once (engineering-rigour.md WI-3). `queryKeys` is the one
// key factory: a read's cache key and every invalidation of it come from here,
// so a command's re-read (law 7) can't miss a read by spelling its key
// differently. `reads` gives each engine read its `queryOptions`: the key and
// the call, plus a cache lifetime where every use agrees on one. The areas add
// polling, retry and `enabled` where they use them.
//
// The read hooks more than one area uses live here too. Each area's own
// queries.ts keeps its area-only reads and its commands.

import { queryOptions, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMediaQuery } from '@mantine/hooks'
import type { EngineClient } from '../api/client'
import { useEngine } from '../api/engine'
import { findTaskRound, taskRoundLabel, type TaskRoundRef } from './taskRounds'

export type PeopleCriterion = { Name: string } | { Email: string }

const at = (r: TaskRoundRef) => [r.competitionId, r.phaseOrdinal, r.roundOrdinal, r.taskRoundOrdinal] as const

/**
 * Cache keys. Invalidating a key also re-reads every key it prefixes: a
 * task-round's results cover each group's, and its entries cover each
 * competitor's `Original` entry.
 */
export const queryKeys = {
  linkSignIn: ['session', 'link-sign-in'] as const,
  whoAmI: ['session', 'who-am-i'] as const,
  competitions: ['competitions'] as const,
  /** The competitions the signed-in person is a competitor in. */
  myCompetitions: ['my-competitions'] as const,
  competition: (competitionId: string) => ['competition', competitionId] as const,
  roster: (competitionId: string) => ['competition-roster', competitionId] as const,
  competitionPenalties: (competitionId: string) => ['competition-penalties', competitionId] as const,
  /** Both shapes of the competition's event log; it prefixes each `eventLog`. */
  eventLogs: (competitionId: string) => ['competition-event-log', competitionId] as const,
  eventLog: (competitionId: string, includePayload: boolean) =>
    ['competition-event-log', competitionId, includePayload] as const,
  people: ['people'] as const,
  peopleSearch: (criterion: PeopleCriterion) => ['people', criterion] as const,
  person: (personId: string) => ['person', personId] as const,
  /** The caller's pilot groups; it prefixes each group's own read. */
  pilotGroups: ['pilot-groups'] as const,
  pilotGroup: (pilotGroupId: string) => ['pilot-groups', pilotGroupId] as const,
  classDefinitions: ['class-definitions'] as const,
  tapes: ['tapes'] as const,
  drawMatrix: (competitionId: string) => ['draw-matrix', competitionId] as const,
  drawDiagnostics: (competitionId: string) => ['draw-diagnostics', competitionId] as const,
  recording: (r: TaskRoundRef) => ['task-round-recording', ...at(r)] as const,
  /** Keys no read of its own: the prefix of each competitor's `originalEntry`. */
  entries: (r: TaskRoundRef) => ['entries', ...at(r)] as const,
  /** The competitor's live `Original` entry, found through `/entries` (score/capture.ts `findOriginalEntry`). */
  originalEntry: (r: TaskRoundRef, competitorId: string, groupId?: string) =>
    (groupId === undefined
      ? ['entries', ...at(r), competitorId]
      : ['entries', ...at(r), competitorId, groupId]) as readonly unknown[],
  entry: (entryId: string) => ['entry', entryId] as const,
  taskRoundEntries: (r: TaskRoundRef) => ['task-round-entries', ...at(r)] as const,
  /** Keys no read of its own: the prefix of every task-round's results in the competition. */
  taskRoundResults: (competitionId: string) => ['task-round-result', competitionId] as const,
  taskRoundResult: (r: TaskRoundRef) => ['task-round-result', ...at(r)] as const,
  groupResult: (r: TaskRoundRef, groupId: string) => ['task-round-result', ...at(r), groupId] as const,
  standings: (competitionId: string) => ['competition-result', competitionId] as const,
  competitionProgress: (competitionId: string) => ['competition-progress', competitionId] as const,
  pendingTieBreaks: (competitionId: string) => ['competition-pending-tie-breaks', competitionId] as const,
  teamResult: (competitionId: string) => ['competition-team-result', competitionId] as const,
}

/**
 * Every read a ruling can change the results of (organiser-day-board.md): the
 * standings, team standings and pending ties, every task-round's results, and
 * the event log the detailed view reads penalties from. A command that
 * changes what the engine computes re-reads all of them (law 7).
 */
export function resultKeys(competitionId: string) {
  return [
    queryKeys.standings(competitionId),
    queryKeys.competitionProgress(competitionId),
    queryKeys.teamResult(competitionId),
    queryKeys.pendingTieBreaks(competitionId),
    queryKeys.taskRoundResults(competitionId),
    queryKeys.eventLogs(competitionId),
    queryKeys.competitionPenalties(competitionId),
  ]
}

const FIVE_MINUTES = 5 * 60 * 1000
// The competitions list, and which of them are the person's, change rarely, and
// the landing reads both then shows the list at the same URL: a short stale time
// stops that second mount refetching them (competitor-shell.md WI-2).
const THIRTY_SECONDS = 30 * 1000

const taskRoundParams = (r: TaskRoundRef) => ({
  CompetitionRef: r.competitionId,
  PhaseOrdinal: r.phaseOrdinal,
  RoundOrdinal: r.roundOrdinal,
  TaskRoundOrdinal: r.taskRoundOrdinal,
})

/** Each engine read's key and call. */
export const reads = {
  whoAmI: (engine: EngineClient) =>
    queryOptions({ queryKey: queryKeys.whoAmI, queryFn: () => engine.query('/who-am-i') }),
  competitions: (engine: EngineClient) =>
    queryOptions({
      queryKey: queryKeys.competitions,
      queryFn: () => engine.query('/competitions'),
      staleTime: THIRTY_SECONDS,
    }),
  /** One row per competition the caller is a competitor in, at any date, withdrawn ones flagged. */
  myCompetitions: (engine: EngineClient) =>
    queryOptions({
      queryKey: queryKeys.myCompetitions,
      queryFn: () => engine.query('/my-competitions'),
      staleTime: THIRTY_SECONDS,
    }),
  competition: (engine: EngineClient, competitionId: string) =>
    queryOptions({
      queryKey: queryKeys.competition(competitionId),
      queryFn: () => engine.query('/competition', { Id: competitionId }),
    }),
  roster: (engine: EngineClient, competitionId: string) =>
    queryOptions({
      queryKey: queryKeys.roster(competitionId),
      queryFn: () => engine.query('/competition-roster', { CompetitionRef: competitionId }),
    }),
  /** Every penalty recorded in the competition, with its effect, amount, reason and recorder. */
  competitionPenalties: (engine: EngineClient, competitionId: string) =>
    queryOptions({
      queryKey: queryKeys.competitionPenalties(competitionId),
      queryFn: () => engine.query('/competition-penalties', { Id: competitionId }),
    }),
  eventLog: (engine: EngineClient, competitionId: string, includePayload: boolean) =>
    queryOptions({
      queryKey: queryKeys.eventLog(competitionId, includePayload),
      queryFn: () => engine.query('/competition-event-log', { Id: competitionId, IncludePayload: includePayload }),
    }),
  /** People found by a name or an exact email; without a criterion, the key only (callers disable it). */
  people: (engine: EngineClient, criterion: PeopleCriterion | undefined) =>
    queryOptions({
      queryKey: criterion ? queryKeys.peopleSearch(criterion) : queryKeys.people,
      queryFn: () => engine.query('/people', criterion),
    }),
  person: (engine: EngineClient, personId: string) =>
    queryOptions({ queryKey: queryKeys.person(personId), queryFn: () => engine.query('/person', { Id: personId }) }),
  /** The caller's own pilot groups: the engine filters by the token (pilot-groups.md WI-1). */
  pilotGroups: (engine: EngineClient) =>
    queryOptions({ queryKey: queryKeys.pilotGroups, queryFn: () => engine.query('/pilot-groups') }),
  /** One pilot group, its members named. */
  pilotGroup: (engine: EngineClient, pilotGroupId: string) =>
    queryOptions({
      queryKey: queryKeys.pilotGroup(pilotGroupId),
      queryFn: () => engine.query('/pilot-group', { Id: pilotGroupId }),
    }),
  /** The active class definitions. They change rarely, so they are kept for a while. */
  classDefinitions: (engine: EngineClient) =>
    queryOptions({
      queryKey: queryKeys.classDefinitions,
      queryFn: () => engine.query('/class-definitions', { ActiveOnly: true }),
      staleTime: FIVE_MINUTES,
    }),
  /** The landing-tape catalogue: frozen reference data, kept for a while. */
  tapes: (engine: EngineClient) =>
    queryOptions({ queryKey: queryKeys.tapes, queryFn: () => engine.query('/tapes'), staleTime: FIVE_MINUTES }),
  drawMatrix: (engine: EngineClient, competitionId: string) =>
    queryOptions({
      queryKey: queryKeys.drawMatrix(competitionId),
      queryFn: () => engine.query('/draw-matrix', { CompetitionRef: competitionId }),
    }),
  drawDiagnostics: (engine: EngineClient, competitionId: string) =>
    queryOptions({
      queryKey: queryKeys.drawDiagnostics(competitionId),
      queryFn: () => engine.query('/draw-diagnostics', { CompetitionRef: competitionId }),
    }),
  recording: (engine: EngineClient, r: TaskRoundRef) =>
    queryOptions({
      queryKey: queryKeys.recording(r),
      queryFn: () => engine.query('/task-round-recording', taskRoundParams(r)),
    }),
  entry: (engine: EngineClient, entryId: string) =>
    queryOptions({ queryKey: queryKeys.entry(entryId), queryFn: () => engine.query('/entry', { Id: entryId }) }),
  /** Every entry of a task-round with its flights and measurements, in one read (ss_batched-entry-read.md). */
  taskRoundEntries: (engine: EngineClient, r: TaskRoundRef) =>
    queryOptions({
      queryKey: queryKeys.taskRoundEntries(r),
      queryFn: () => engine.query('/task-round-entries', taskRoundParams(r)),
    }),
  taskRoundResult: (engine: EngineClient, r: TaskRoundRef) =>
    queryOptions({
      queryKey: queryKeys.taskRoundResult(r),
      queryFn: () => engine.query('/task-round-result', taskRoundParams(r)),
    }),
  groupResult: (engine: EngineClient, r: TaskRoundRef, groupId: string) =>
    queryOptions({
      queryKey: queryKeys.groupResult(r, groupId),
      queryFn: () => engine.query('/task-round-result', { ...taskRoundParams(r), GroupRef: groupId }),
    }),
  standings: (engine: EngineClient, competitionId: string) =>
    queryOptions({
      queryKey: queryKeys.standings(competitionId),
      queryFn: () => engine.query('/competition-result', { CompetitionRef: competitionId }),
    }),
  competitionProgress: (engine: EngineClient, competitionId: string) =>
    queryOptions({
      queryKey: queryKeys.competitionProgress(competitionId),
      queryFn: () => engine.query('/competition-progress', { CompetitionRef: competitionId }),
    }),
  pendingTieBreaks: (engine: EngineClient, competitionId: string) =>
    queryOptions({
      queryKey: queryKeys.pendingTieBreaks(competitionId),
      queryFn: () => engine.query('/competition-pending-tie-breaks', { CompetitionRef: competitionId }),
    }),
  teamResult: (engine: EngineClient, competitionId: string) =>
    queryOptions({
      queryKey: queryKeys.teamResult(competitionId),
      queryFn: () => engine.query('/competition-team-result', { CompetitionRef: competitionId }),
    }),
}

// ---- Reads more than one area uses -------------------------------------------

/** The competition's full record: competitors, phases, capture policy and the rest. */
export function useCompetitionRecord(competitionId: string, options?: { enabled?: boolean }) {
  const engine = useEngine()
  return useQuery({ ...reads.competition(engine, competitionId), enabled: options?.enabled ?? true })
}

/** Competitor numbers and names, for anyone signed in. */
export function useRoster(competitionId: string) {
  const engine = useEngine()
  return useQuery(reads.roster(engine, competitionId))
}

/** The competition's recorded penalties (discretionary-penalties.md WI-3); polled when `poll` (ms) is given, as the detailed results do. */
export function useCompetitionPenalties(competitionId: string, poll?: number) {
  const engine = useEngine()
  return useQuery({ ...reads.competitionPenalties(engine, competitionId), refetchInterval: poll })
}

/** The active class definitions. */
export function useClassDefinitions(options?: { enabled?: boolean }) {
  const engine = useEngine()
  return useQuery({ ...reads.classDefinitions(engine), enabled: options?.enabled ?? true })
}

/** Who is recorded in one task-round, and what is missing. Polled when `poll` (ms) is given. */
export function useRecording(r: TaskRoundRef, poll?: number, enabled = true) {
  const engine = useEngine()
  return useQuery({ ...reads.recording(engine, r), refetchInterval: poll, enabled })
}

/** The recording view of several task-rounds at once, for the task-round lists. */
export function useRecordings(refs: TaskRoundRef[], poll?: number) {
  const engine = useEngine()
  return useQueries({ queries: refs.map((r) => ({ ...reads.recording(engine, r), refetchInterval: poll })) })
}

/** A task-round's label once the competition's record is in, for a page title; `undefined` until then. */
export function useTaskRoundLabel(competitionId: string, at: TaskRoundRef | undefined): string | undefined {
  const competition = useCompetitionRecord(competitionId).data?.competition
  const drawn = competition && at ? findTaskRound(competition, at) : undefined
  return competition && drawn ? taskRoundLabel(competition, drawn) : undefined
}

// ---- Reads more than one area uses (results and organise share these) --------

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

/** Every group's results in one task-round. */
export function useTaskRoundResult(r: TaskRoundRef, poll: number, enabled = true) {
  const engine = useEngine()
  return useQuery({ ...reads.taskRoundResult(engine, r), refetchInterval: poll, enabled })
}

/** Every group's results in several task-rounds at once: polled when `poll` is given, read once otherwise. */
export function useTaskRoundResults(refs: TaskRoundRef[], poll?: number) {
  const engine = useEngine()
  return useQueries({
    queries: refs.map((r) => ({ ...reads.taskRoundResult(engine, r), refetchInterval: poll })),
  })
}

/** Every entry opened in one task-round with its flights and measurements, polled when `poll` is given. */
export function useTaskRoundEntries(r: TaskRoundRef, poll?: number) {
  const engine = useEngine()
  return useQuery({ ...reads.taskRoundEntries(engine, r), refetchInterval: poll })
}

/** The coordinate a ruling re-reads: a task-round with the group, pilot and entry it acted on. */
export interface RulingTarget extends TaskRoundRef {
  groupId: string
  competitorId: string
  entryId?: string
}

/**
 * Re-reads everything a ruling on an entry touches: the task-round's recording,
 * the pilot's `Original` entry, the entry itself, the task-round's entries and
 * the group's result (law 7). Shared by capture and by the organiser's rulings.
 */
export function useRefetchRuling() {
  const queryClient = useQueryClient()
  return (target: RulingTarget) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.recording(target) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.originalEntry(target, target.competitorId) }),
      ...(target.entryId ? [queryClient.invalidateQueries({ queryKey: queryKeys.entry(target.entryId) })] : []),
      queryClient.invalidateQueries({ queryKey: queryKeys.taskRoundEntries(target) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.groupResult(target, target.groupId) }),
    ])
}
