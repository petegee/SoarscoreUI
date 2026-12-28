// The person's own competitions, for the list's default view and the landing's
// target (my-competitions-by-default.md; competitor-refinements.md WI-2). The
// ones they organise are read off the summary's `organiserRef`; the ones they
// are in come from `/my-competitions` (ss_my-competitions-read.md WI-1).

import { useQuery } from '@tanstack/react-query'
import { useEngine } from '../api/engine'
import { reads } from '../common/queries'
import { usePerson } from '../session/person'
import { canScore, isOrganiser, type CompetitionSummary } from '../shell/access'
import { localToday, whenIs } from './dates'
import { useCompetitions } from './useCompetitions'

export const competitionIdOf = (competition: CompetitionSummary): string => competition.id.value ?? ''

export interface EnteredIn {
  /** The ids of the competitions the person is in; empty until known. */
  ids: ReadonlySet<string>
  /** Not known yet, and not failed either. */
  pending: boolean
  /** The engine is being asked, the first time or again after a failure. */
  asking: boolean
  /** Whether the engine couldn't be asked, still so while it is asked again. */
  failed: boolean
  retrying: boolean
  retry: () => void
}

/** Which competitions the person is in, at any date: a live (not withdrawn) competitor. */
export function useEnteredIn(): EnteredIn {
  const engine = useEngine()
  const mine = useQuery(reads.myCompetitions(engine))
  const live = (mine.data ?? []).filter((row) => !row.withdrawn)
  // A retry puts a failed read back to pending; its error count remembers.
  const failed = mine.errorUpdateCount > 0 && mine.data === undefined
  return {
    ids: new Set(live.map((row) => row.competitionRef.value ?? '')),
    pending: mine.isPending && !failed,
    asking: mine.isPending,
    failed,
    retrying: failed && mine.isFetching,
    retry: () => void mine.refetch(),
  }
}

/**
 * Today's competitions the person is own-first in: the landing's single target,
 * and the cards that offer their entries. It is `ownFirst` (shell/access.ts)
 * without the full record: a live competitor the capture policy admits, and not
 * an organiser.
 */
export function useTodaysOwnFirst(): { own: CompetitionSummary[]; pending: boolean } {
  const person = usePerson()
  const competitions = useCompetitions()
  const enteredIn = useEnteredIn()
  const own = isOrganiser(person)
    ? []
    : (competitions.data ?? []).filter(
        (c) => whenIs(c, localToday()) === 'today' && enteredIn.ids.has(competitionIdOf(c)) && canScore(person, c),
      )
  // An organiser has none whatever the answer, so they don't wait for it.
  return { own, pending: competitions.isPending || (!isOrganiser(person) && enteredIn.asking) }
}

/** Whether the engine says the person organises the competition; never, when their id isn't known. */
export function isOrganisedBy(competition: CompetitionSummary, personId: string | null | undefined): boolean {
  return personId != null && competition.organiserRef?.value?.toLowerCase() === personId.toLowerCase()
}
