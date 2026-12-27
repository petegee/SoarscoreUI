// The person's own competitions, for the list's default view and the landing's
// target (my-competitions-by-default.md WI-1; competitor-refinements.md WI-2).
// The ones they organise are read off the summary's `organiserRef`. The engine
// has no cross-competition "my entries" read, so the ones they are in come from
// each competition's `/competition` record, shared through the query cache. The
// payload cost is in kanban/tech-debt.md; a proper read is handed over in
// `ss_my-competitions-read.md`.

import { useQueries } from '@tanstack/react-query'
import { useEngine } from '../api/engine'
import { reads } from '../common/queries'
import { usePerson } from '../session/person'
import { isLiveCompetitor, isOrganiser, ownFirst, type CompetitionSummary } from '../shell/access'
import { localToday, whenIs } from './dates'
import { useCompetitions } from './useCompetitions'

export const competitionIdOf = (competition: CompetitionSummary): string => competition.id.value ?? ''

/**
 * Today's competitions the person is own-first in: the landing's single target,
 * and the cards that offer their entries. Today's records are folded only
 * when `enabled`; skipped, it reads nothing and returns none.
 */
export function useTodaysOwnFirst(enabled: boolean): { own: CompetitionSummary[]; pending: boolean } {
  const person = usePerson()
  const engine = useEngine()
  const competitions = useCompetitions()
  const today = (competitions.data ?? []).filter((c) => whenIs(c, localToday()) === 'today')
  const records = useQueries({
    // `ownFirst` never holds for an organiser, so their records aren't read for it.
    queries: enabled && !isOrganiser(person) ? today.map((c) => reads.competition(engine, competitionIdOf(c))) : [],
  })
  const own = today.filter((_, index) => {
    const record = records[index]?.data?.competition
    return record ? ownFirst(person, record) : false
  })
  return { own, pending: enabled && (competitions.isPending || records.some((r) => r.isPending)) }
}

// The field changes rarely, and each record is large, so an answer is kept a
// while: flipping a switch or refocusing the window doesn't read them all again.
const ENTERED_IN_STALE_TIME = 5 * 60 * 1000

export interface EnteredIn {
  /** The ids of the competitions the person is in, as far as is known yet. */
  ids: ReadonlySet<string>
  pending: boolean
  /** Whether some competitions couldn't be checked, still so while they are tried again. */
  incomplete: boolean
  retrying: boolean
  retry: () => void
}

/**
 * Which of `candidates` the person is in: a live (not withdrawn) entry,
 * whatever the capture policy and their role. One `/competition` read per
 * candidate, so callers pass only the ones the answer matters for.
 */
export function useEnteredIn(candidates: readonly CompetitionSummary[]): EnteredIn {
  const person = usePerson()
  const engine = useEngine()
  // Someone with no person id can't be in any: nothing to read.
  const asked = person.personId?.value ? candidates : []
  const records = useQueries({
    queries: asked.map((c) => ({
      ...reads.competition(engine, competitionIdOf(c)),
      staleTime: ENTERED_IN_STALE_TIME,
    })),
  })
  const entered = asked.filter((_, index) => {
    const record = records[index]?.data?.competition
    return record ? isLiveCompetitor(person, record) : false
  })
  // A retry puts a failed read back to pending; its error count remembers.
  const failed = records.filter((r) => r.errorUpdateCount > 0 && r.data === undefined)
  return {
    ids: new Set(entered.map(competitionIdOf)),
    pending: records.some((r) => r.isPending),
    incomplete: failed.length > 0,
    retrying: failed.some((r) => r.isFetching),
    retry: () => failed.forEach((r) => void r.refetch()),
  }
}

/** Whether the engine says the person organises the competition; never, when their id isn't known. */
export function isOrganisedBy(competition: CompetitionSummary, personId: string | null | undefined): boolean {
  return personId != null && competition.organiserRef?.value?.toLowerCase() === personId.toLowerCase()
}
