// The person's "my competitions", for the list's default filter and the
// landing's target (competitor-refinements.md WI-1, WI-2). The engine has no
// cross-competition "my entries" read, so "entered in" is a fold of today's
// `/competition` records — the same fold the landing makes, shared through the
// query cache. The other half, the competitions they organise, is read off the
// summary's `organiserRef`. The payload cost is in kanban/tech-debt.md; a
// proper read is handed over in `ss_my-competitions-read.md`.

import { useQueries } from '@tanstack/react-query'
import { useEngine } from '../api/engine'
import { reads } from '../common/queries'
import { usePerson } from '../session/person'
import { ownFirst, type CompetitionSummary } from '../shell/access'
import { localToday, whenIs } from './dates'
import { useCompetitions } from './useCompetitions'

export const competitionIdOf = (competition: CompetitionSummary): string => competition.id.value ?? ''

/**
 * Today's competitions the person is own-first in: the landing's single target,
 * and the entered-in half of "my competitions". Today's records are folded only
 * when `enabled`; skipped, it reads nothing and returns none.
 */
export function useTodaysOwnFirst(enabled: boolean): { own: CompetitionSummary[]; pending: boolean } {
  const person = usePerson()
  const engine = useEngine()
  const competitions = useCompetitions()
  const today = (competitions.data ?? []).filter((c) => whenIs(c, localToday()) === 'today')
  const records = useQueries({
    queries: enabled ? today.map((c) => reads.competition(engine, competitionIdOf(c))) : [],
  })
  const own = today.filter((_, index) => {
    const record = records[index]?.data?.competition
    return record ? ownFirst(person, record) : false
  })
  return { own, pending: enabled && (competitions.isPending || records.some((r) => r.isPending)) }
}

/**
 * Whether a competition is one of the person's: they organise it, or it is one
 * of today's they are entered in. A best effort — the engine cannot say which
 * older competitions they entered (ss_my-competitions-read.md).
 */
export function isMine(
  competition: CompetitionSummary,
  personId: string | undefined,
  todaysOwnIds: ReadonlySet<string>,
): boolean {
  if (personId !== undefined && competition.organiserRef?.value?.toLowerCase() === personId) return true
  return todaysOwnIds.has(competitionIdOf(competition))
}
