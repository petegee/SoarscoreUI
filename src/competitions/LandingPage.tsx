// The app's landing (competitor-shell.md WI-2; competitor-refinements.md WI-2).
// Opening the app goes straight to the Enter tab of today's competition the
// person is a live competitor in ("own-first") when there is exactly one. With
// none, or with more than one, it is the competitions list, which opens on the
// person's own competitions (my-competitions-by-default.md).
//
// "Today's, entered in" is a fold, not a read: `/competitions` carries no
// competitor list, so each of today's records is read once (the same
// `/competition` key the list and the competition's own pages read) and checked
// with `ownFirst`. The payload cost is recorded in kanban/tech-debt.md.

import { Navigate } from '@tanstack/react-router'
import { useState } from 'react'
import { PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { CompetitionsPage } from './CompetitionsPage'
import { competitionIdOf, useTodaysOwnFirst } from './myCompetitions'

export function LandingPage() {
  usePageTitle('Competitions')
  // Decided once per visit: the list reads these same records again, and going
  // back to the loader when one is re-read would unmount the list, whose next
  // mount re-reads a failed one, without end.
  const [listChosen, setListChosen] = useState(false)
  const { own, pending } = useTodaysOwnFirst(!listChosen)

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
