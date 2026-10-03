// Stand-ins for the areas whose stories haven't built them yet
// (kanban/completed/app-shell-and-navigation.md WI-5). Each still honours who
// may use it, so a URL can't open a door the navigation keeps shut.

import { useParams } from '@tanstack/react-router'
import { useCompetition } from '../competitions/useCompetitions'
import { usePerson } from '../session/person'
import { canScore, scoringRefusal } from '../shell/access'
import { ComingSoon, Refused } from '../shell/notices'

/** Replaced by kanban/backlog/score-capture.md. */
export function ScorePage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/score' })
  const person = usePerson()
  const { competition } = useCompetition(competitionId)
  // The competition layout above shows loading, failure and not-found.
  if (!competition) return null

  if (!canScore(person, competition)) {
    return (
      <Refused title="You can't enter scores for this competition">
        {scoringRefusal(person, competition)} Ask an organiser if you should be able to.
      </Refused>
    )
  }
  return (
    <ComingSoon title="Score">
      Entering scores is on its way. You'll choose a round and a pilot, then record what you
      timed.
    </ComingSoon>
  )
}

/** Replaced by kanban/backlog/results-and-standings.md. */
export function ResultsPage() {
  return (
    <ComingSoon title="Results">
      Current standings and each round's results are on their way.
    </ComingSoon>
  )
}
