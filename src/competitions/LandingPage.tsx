// The app's landing (competitor-shell.md WI-2; competitor-refinements.md WI-2).
// Opening the app goes straight to the Enter tab of today's competition the
// person is a live competitor in ("own-first") when there is exactly one. With
// none, or with more than one, it is the competitions list, which defaults to
// "My competitions" (WI-1) so the person still lands among theirs.
//
// "Today's, entered in" is a fold, not a read: `/competitions` carries no
// competitor list, so each of today's records is read once (the same
// `/competition` key the list and the competition's own pages read) and checked
// with `ownFirst`. The payload cost is recorded in kanban/tech-debt.md.

import { Navigate } from '@tanstack/react-router'
import { PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { CompetitionsPage } from './CompetitionsPage'
import { competitionIdOf, useTodaysOwnFirst } from './myCompetitions'

export function LandingPage() {
  usePageTitle('Competitions')
  const { own, pending } = useTodaysOwnFirst(true)

  if (pending) return <PageLoader label="Finding today's competition…" />

  const only = own.length === 1 ? own[0] : undefined
  if (only) {
    return (
      <Navigate to="/competitions/$competitionId/enter" params={{ competitionId: competitionIdOf(only) }} replace />
    )
  }

  // More than one today: the list is the selection page, defaulted to their
  // competitions (WI-1). None today: the list as usual, showing all.
  return <CompetitionsPage mineByDefault={own.length > 1} />
}
