// Reads and commands for organising a competition
// (competition-setup.md WI-1). Each command is one
// mutation. It resolves only once everything it touched has been re-read
// from the engine (law 7), so the screen never shows a guess.

import { useMutation, useQueries, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import type { Outcome, Schema } from '../api/client'
import { useEngine } from '../api/engine'
import {
  queryKeys,
  reads,
  resultKeys,
  useRefetchRuling,
  type PeopleCriterion,
  type RulingTarget,
} from '../common/queries'
import type { TaskRoundRef } from '../common/taskRounds'

/**
 * The competition's immutable event log: the competition stream, then every
 * entry stream in contest order (competition-event-history.md
 * WI-1). Payloads are opt-in on the engine, so the key carries the choice and
 * the previous shape stays on screen while the other arrives.
 */
export function useCompetitionEventLog(competitionId: string, includePayload: boolean) {
  const engine = useEngine()
  return useQuery({
    ...reads.eventLog(engine, competitionId, includePayload),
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
      ...reads.person(engine, personId),
      staleTime: 5 * 60 * 1000,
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
    ...reads.people(engine, criterion),
    enabled: criterion !== undefined,
    // Keep the last letters' results visible while the next ones arrive.
    placeholderData: (previous) => previous,
  })
}

/** One person's record, by id (organisers may read anyone's). */
export function usePersonRecord(personId: string) {
  const engine = useEngine()
  return useQuery(reads.person(engine, personId))
}

/**
 * How often each pair of competitors meets in the live draw, with the engine's
 * own summary figures (draw-review.md WI-1). Read only
 * while a phase exists.
 */
export function useDrawMatrix(competitionId: string) {
  const engine = useEngine()
  return useQuery(reads.drawMatrix(engine, competitionId))
}

/** Protected pairs the live draw puts in the same group. Read only while a phase exists and protects someone. */
export function useDrawDiagnostics(competitionId: string, enabled: boolean) {
  const engine = useEngine()
  return useQuery({ ...reads.drawDiagnostics(engine, competitionId), enabled })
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
    onSuccess: () => refetch(queryKeys.competitions),
  })
}

export function useRegisterPerson() {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (body: Schema<'RegisterPerson'>) => engine.command('/register-person', body),
    onSuccess: () => refetch(queryKeys.people),
  })
}

/** Links a sign-in to an existing person (link-sign-in.md WI-3). */
export function useBindIdentity(personId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (signIn: Schema<'IdentityLink'>) =>
      engine.command('/bind-identity', { personRef: { value: personId }, ...signIn }),
    // Refused or not: a link whose answer was lost has still landed.
    onSettled: () => refetch(queryKeys.person(personId)),
  })
}

// Who is in the field. An organiser can register or withdraw themselves, so
// their own competitions are re-read too.
function fieldKeys(competitionId: string): QueryKey[] {
  return [queryKeys.competition(competitionId), queryKeys.roster(competitionId), queryKeys.myCompetitions]
}

export function useRegisterCompetitor(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (personId: Schema<'PersonId'>) =>
      engine.command('/register-competitor', { competitionId: { value: competitionId }, personId }),
    onSuccess: () => refetch(...fieldKeys(competitionId)),
  })
}

export function useWithdrawCompetitor(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (competitorId: Schema<'CompetitorId'>) =>
      engine.command('/withdraw-competitor', { competitionId: { value: competitionId }, competitorId }),
    onSuccess: () => refetch(...fieldKeys(competitionId)),
  })
}

// The draw (draw-review.md WI-1). Each re-reads the
// competition, the list (its summary state follows the draw) and the draw's
// reviews, which describe whatever phase is now live.
function drawKeys(competitionId: string): QueryKey[] {
  return [
    queryKeys.competition(competitionId),
    queryKeys.competitions,
    queryKeys.drawMatrix(competitionId),
    queryKeys.drawDiagnostics(competitionId),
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
      dummies,
    }: {
      rounds: number
      taskRefs?: string[]
      targetGroupSize?: number
      targetGroupSizes?: (number | null)[]
      dummies?: Schema<'DummySetting'>
    }) =>
      engine.command('/draw-phase', {
        competitionId: { value: competitionId },
        rounds,
        taskRefs,
        ...(targetGroupSize === undefined ? {} : { targetGroupSize }),
        ...(targetGroupSizes === undefined ? {} : { targetGroupSizes }),
        ...(dummies === undefined || dummies === 'Off' ? {} : { dummies }),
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

// Protection groups (protection-groups.md WI-1). One
// command each (law 5), following the useRejectDraw template: the
// competitionRef id-object the protection schemas have. Membership lives in
// /competition alone, so each re-reads only that (law 7).

export function useDefineProtectionGroup(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (name: string) =>
      engine.command('/define-protection-group', { competitionRef: { value: competitionId }, name }),
    onSuccess: () => refetch(queryKeys.competition(competitionId)),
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
    onSuccess: () => refetch(queryKeys.competition(competitionId)),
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
    onSuccess: () => refetch(queryKeys.competition(competitionId)),
  })
}

// Scoring teams (scoring-teams.md WI-1). One command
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
    onSuccess: () => refetch(queryKeys.competition(competitionId)),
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
    onSuccess: () => refetch(queryKeys.competition(competitionId)),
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
    onSuccess: () => refetch(queryKeys.competition(competitionId)),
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
    onSuccess: () => refetch(queryKeys.competition(competitionId)),
  })
}

// The team protection link (team-protection-link.md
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
    onSuccess: () => refetch(queryKeys.competition(competitionId)),
  })
}

// Landing tapes (class-parameters-and-instruments.md
// WI-3). The catalogue is frozen reference data, so it is kept for a while.
// The Details & settings page's Save declares or corrects the picked scale and
// re-reads the competition (PrepareDetailsPage.tsx).
export function useTapes() {
  const engine = useEngine()
  return useQuery(reads.tapes(engine))
}

// Pilot groups (pilot-groups.md WI-1): the organiser's own working sets of
// people, across competitions. The engine filters by the token, so nothing
// here names an owner. One command each (law 5); each re-reads the list,
// which prefixes every group's own read (law 7).

export function usePilotGroups(enabled = true) {
  const engine = useEngine()
  return useQuery({ ...reads.pilotGroups(engine), enabled })
}

export function usePilotGroup(pilotGroupId: string | undefined) {
  const engine = useEngine()
  return useQuery({ ...reads.pilotGroup(engine, pilotGroupId ?? ''), enabled: pilotGroupId !== undefined })
}

export function useCreatePilotGroup() {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (name: string) => engine.command('/create-pilot-group', { name, members: [] }),
    onSuccess: () => refetch(queryKeys.pilotGroups),
  })
}

export function useRenamePilotGroup(pilotGroupId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (name: string) => engine.command('/rename-pilot-group', { id: { value: pilotGroupId }, name }),
    onSuccess: () => refetch(queryKeys.pilotGroups),
  })
}

export function useAddPilotGroupMember(pilotGroupId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (personRef: Schema<'PersonId'>) =>
      engine.command('/add-pilot-group-member', { id: { value: pilotGroupId }, personRef }),
    onSuccess: () => refetch(queryKeys.pilotGroups),
  })
}

export function useRemovePilotGroupMember(pilotGroupId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (personRef: Schema<'PersonId'>) =>
      engine.command('/remove-pilot-group-member', { id: { value: pilotGroupId }, personRef }),
    onSuccess: () => refetch(queryKeys.pilotGroups),
  })
}

/**
 * Deleting re-reads only the list: the group's own read would now be refused
 * while its page is still leaving. A later visit re-reads it and is told the
 * group is gone.
 */
export function useDeletePilotGroup(pilotGroupId: string) {
  const engine = useEngine()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => engine.command('/delete-pilot-group', { id: { value: pilotGroupId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.pilotGroups, exact: true }),
  })
}

// The day board's rulings (organiser-day-board.md WI-2, WI-4). Each is one
// command. Each re-reads the competition (task-round states and recorded
// penalties live there), the task-round's recording, and every read whose
// results the ruling changes (law 7).

/** Reopening or annulling a task-round, each with its reason. */
export function useTaskRoundRuling(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({
      command,
      target,
      reason,
    }: {
      command: '/reopen-task-round' | '/annul-task-round'
      target: TaskRoundRef
      reason: string
    }) =>
      engine.command(command, {
        competitionRef: { value: competitionId },
        phaseOrdinal: target.phaseOrdinal,
        roundOrdinal: target.roundOrdinal,
        taskRoundOrdinal: target.taskRoundOrdinal,
        reason,
      }),
    onSuccess: (_data, { target }) =>
      refetch(queryKeys.competition(competitionId), queryKeys.recording(target), ...resultKeys(competitionId)),
  })
}

/** A penalty against a competitor, for the competition or one task-round of it. */
export function useRecordCompetitionPenalty(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (body: Omit<Schema<'RecordCompetitionPenalty'>, 'competitionRef'>) =>
      engine.command('/record-competition-penalty', { competitionRef: { value: competitionId }, ...body }),
    onSuccess: () => refetch(queryKeys.competition(competitionId), ...resultKeys(competitionId)),
  })
}

/** A conduct ruling the class doesn't list: the CD chooses the effect and says why (discretionary-penalties.md WI-1). */
export function useRecordDiscretionaryPenalty(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (body: Omit<Schema<'RecordDiscretionaryPenalty'>, 'competitionRef'>) =>
      engine.command('/record-discretionary-penalty', { competitionRef: { value: competitionId }, ...body }),
    onSuccess: () => refetch(queryKeys.competition(competitionId), ...resultKeys(competitionId)),
  })
}

// The Contest Director's reflights (reflights.md WI-1 to WI-5). Each act is one
// command with its own mutation. A group, its spots and its entries change the
// task-round's recording and draw; a ruling changes the results (law 7).

/** The task-round's coordinate, as every reflight command names it. */
function coordinate(target: TaskRoundRef) {
  return {
    competitionRef: { value: target.competitionId },
    phaseOrdinal: target.phaseOrdinal,
    roundOrdinal: target.roundOrdinal,
    taskRoundOrdinal: target.taskRoundOrdinal,
  }
}

/** Appends a reflight group to a task-round, with its members and reason. Resolves to the new group's id. */
export function useAppendReflightGroup() {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({ target, members, reason }: { target: TaskRoundRef; members: string[]; reason: string }) =>
      engine.command('/append-reflight-group', {
        ...coordinate(target),
        members: members.map((value) => ({ value })),
        reason,
      }),
    onSettled: (_data, _error, { target }) =>
      refetch(
        queryKeys.competition(target.competitionId),
        queryKeys.recording(target),
        ...resultKeys(target.competitionId),
      ),
  })
}

/** Assigns the spots of one group, replacing whatever it had: one `/assign-group-spots`. */
export function useAssignGroupSpots() {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({
      target,
      groupId,
      spots,
    }: {
      target: TaskRoundRef
      groupId: string
      spots: { competitorId: string; spot: number }[]
    }) =>
      engine.command('/assign-group-spots', {
        ...coordinate(target),
        groupRef: { value: groupId },
        spots: spots.map((s) => ({ competitorRef: { value: s.competitorId }, spot: s.spot })),
      }),
    onSettled: (_data, _error, { target }) =>
      refetch(queryKeys.competition(target.competitionId), queryKeys.recording(target)),
  })
}

/** Opens one pilot's reflight entry in a group: `Entitled` or `Filler`, with a counts-for round for a make-up. */
export function useOpenReflightEntry() {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({
      target,
      groupId,
      competitorId,
      role,
      countsForRoundOrdinal,
      reason,
    }: {
      target: TaskRoundRef
      groupId: string
      competitorId: string
      role: 'Entitled' | 'Filler'
      countsForRoundOrdinal: number | null
      reason: string | null
    }) =>
      engine.command('/open-entry', {
        ...coordinate(target),
        groupRef: { value: groupId },
        competitorRef: { value: competitorId },
        role,
        countsForRoundOrdinal,
        reason,
      }),
    onSettled: (_data, _error, { target }) =>
      refetch(
        queryKeys.competition(target.competitionId),
        queryKeys.recording(target),
        queryKeys.taskRoundEntries(target),
        ...resultKeys(target.competitionId),
      ),
  })
}

/** Records the CD's ruling on which score counts for one pilot: `Replacement` or `BetterOf`. */
export function useRecordReflightRuling() {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({
      target,
      competitorId,
      selection,
      reason,
      by,
    }: {
      target: TaskRoundRef
      competitorId: string
      selection: 'Replacement' | 'BetterOf'
      reason: string
      by: string
    }) =>
      engine.command('/record-reflight-ruling', {
        ...coordinate(target),
        competitorRef: { value: competitorId },
        selection,
        reason,
        by,
      }),
    onSettled: (_data, _error, { target }) =>
      refetch(queryKeys.competition(target.competitionId), ...resultKeys(target.competitionId)),
  })
}

// The Contest Director's acts that leave Results for Run the day and Close
// (director-shell-run-the-day.md WI-9). Moving a control changes nothing about
// what it sends (law 5); each re-reads exactly what it changes (law 7):
// completing a task-round changes the competition and the standings; finalising
// changes the competition, the list and the standings; a tie-break outcome
// changes the competition and every result read.

/** Completing one task-round (Run the day). The round's state lives on /competition. */
export function useCompleteTaskRound(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (target: TaskRoundRef) =>
      engine.command('/complete-task-round', {
        competitionRef: { value: competitionId },
        phaseOrdinal: target.phaseOrdinal,
        roundOrdinal: target.roundOrdinal,
        taskRoundOrdinal: target.taskRoundOrdinal,
      }),
    onSuccess: () =>
      refetch(
        queryKeys.competition(competitionId),
        queryKeys.standings(competitionId),
        queryKeys.teamResult(competitionId),
      ),
  })
}

/** Declaring the final results (Close). Finalisations live on /competition. */
export function useFinaliseCompetition(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    // `belowMinimumReason` goes only after the engine has refused for a class minimum
    // (finalise.notEnoughRounds / notEnoughTasks): sent when no minimum is unmet, it is refused.
    mutationFn: ({ by, belowMinimumReason }: { by: string; belowMinimumReason?: string }) =>
      engine.command('/finalise-competition', {
        competitionRef: { value: competitionId },
        by,
        ...(belowMinimumReason ? { belowMinimumReason } : {}),
      }),
    onSuccess: () =>
      refetch(
        queryKeys.competition(competitionId),
        queryKeys.competitions,
        queryKeys.standings(competitionId),
        queryKeys.teamResult(competitionId),
      ),
  })
}

/** Settling a pending tie (Close): one command with the directive the engine named, the placings and the reason. */
export function useRecordTieBreakOutcome(competitionId: string) {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: (body: Omit<Schema<'RecordTieBreakOutcome'>, 'competitionRef'>) =>
      engine.command('/record-tie-break-outcome', { competitionRef: { value: competitionId }, ...body }),
    onSuccess: () => refetch(queryKeys.competition(competitionId), ...resultKeys(competitionId)),
  })
}

// The organiser's rulings on an entry (organiser-day-board.md WI-3; moved to
// the task-round detail by director-shell-run-the-day.md WI-8). Each is one
// command. Annulling changes who is recorded, so it re-reads what a capture
// does; a penalty re-reads every result read (law 7).

/** Annuls one entry, with the reason and who ruled. */
export function useAnnulEntry() {
  const engine = useEngine()
  const refetch = useRefetchRuling()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ body }: { target: RulingTarget; body: Schema<'AnnulEntry'> }) =>
      engine.command('/annul-entry', body),
    onSuccess: (_data, { target }) =>
      Promise.all([
        refetch(target),
        queryClient.invalidateQueries({ queryKey: queryKeys.entries(target) }),
        ...resultKeys(target.competitionId).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ]),
  })
}

/** Records one penalty against an entry, scoped to a flight or the entry. */
export function useRecordEntryPenalty() {
  const engine = useEngine()
  const refetch = useRefetch()
  return useMutation({
    mutationFn: ({ body }: { competitionId: string; body: Schema<'RecordEntryPenalty'> }) =>
      engine.command('/record-entry-penalty', body),
    onSuccess: (_data, { competitionId }) => refetch(...resultKeys(competitionId)),
  })
}
