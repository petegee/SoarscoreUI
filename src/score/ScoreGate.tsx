// Who may use the Score area (kanban/in-progress/score-capture.md WI-2). The
// capture policy decides, mirrored by `canScore`; it only decides what to
// show, and the engine still authorises every command
// (`auth.capturePolicy.denied`).

import type { ReactNode } from 'react'
import { useCompetition } from '../competitions/useCompetitions'
import { usePerson } from '../session/person'
import { canScore, scoringRefusal } from '../shell/access'
import { Refused } from '../shell/notices'

export function ScoreGate({ competitionId, children }: { competitionId: string; children: ReactNode }) {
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
  return children
}
