// The app's landing (competitor-shell.md WI-2; competitor-refinements.md WI-2).
// Opening the app goes straight to the Enter tab of today's competition the
// person is a live competitor in when there is exactly one. With
// none, or with more than one, it is the competitions list, which opens on the
// person's own competitions (my-competitions-by-default.md). An organiser who
// competes is sent to their entries only on a narrow screen
// (organiser-pilot-phone-route.md WI-1).
//
// Which competitions they are in comes from `/my-competitions`
// (ss_my-competitions-read.md WI-1).

import { Navigate } from '@tanstack/react-router'
import { useState } from 'react'
import { PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { CompetitionsPage } from './CompetitionsPage'
import { competitionIdOf, useTodaysOwnEntries } from './myCompetitions'

export function LandingPage() {
  usePageTitle('Competitions')
  // Decided once per visit: the list makes these same reads, and going back to
  // the loader when a failed one is asked again would unmount the list, whose
  // next mount asks again, without end.
  const [listChosen, setListChosen] = useState(false)
  const { own, pending } = useTodaysOwnEntries()

  if (!listChosen) {
    if (pending) return <PageLoader label="Finding today's competition…" />

    const only = own.length === 1 ? own[0] : undefined
    if (only) {
      return (
        <Navigate to="/competitions/$competitionId/enter" params={{ competitionId: competitionIdOf(only) }} replace />
      )
    }
    setListChosen(true)
  }

  return <CompetitionsPage />
}
