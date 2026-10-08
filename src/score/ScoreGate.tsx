// Who may use the Score area (kanban/in-progress/score-capture.md WI-2;
// kanban/in-progress/capture-policy-modes.md WI-3). The capture policy
// decides, mirrored by `canScore`; it only decides what to show, and the
// engine still authorises every command (`auth.capturePolicy.denied`,
// `auth.capturePolicy.notOwnEntry`).
//
// The competition list carries no field, so under the competitor modes the
// cards show Score optimistically and this gate checks the full record — a
// live competitor — refusing honestly otherwise.

import type { ReactNode } from 'react'
import { useCompetition } from '../competitions/useCompetitions'
import { useCompetitionRecord } from '../organise/queries'
import { usePerson } from '../session/person'
import type { Person } from '../session/useSession'
import { canScore, canScoreRecord, competitorEntry, scoringRefusal, withdrawnRefusal } from '../shell/access'
import type { CompetitionSummary } from '../shell/access'
import { LoadFailed, Refused } from '../shell/notices'

export function ScoreGate({ competitionId, children }: { competitionId: string; children: ReactNode }) {
  const person = usePerson()
  const { competition } = useCompetition(competitionId)
  // The competition layout above shows loading, failure and not-found.
  if (!competition) return null

  const mode = competition.capturePolicy?.mode
  if (mode === 'CompetitorsOnly' || mode === 'OwnEntryOnly') {
    return (
      <RecordGate competitionId={competitionId} person={person} summary={competition}>
        {children}
      </RecordGate>
    )
  }

  if (!canScore(person, competition)) {
    return (
      <Refused title="You can't enter scores for this competition">
        {scoringRefusal(person, competition)} Ask an organiser if you should be able to.
      </Refused>
    )
  }
  return children
}

/** The competitor modes' gate: a live competitor, organisers always. */
function RecordGate({
  competitionId,
  person,
  summary,
  children,
}: {
  competitionId: string
  person: Person
  summary: CompetitionSummary
  children: ReactNode
}) {
  const record = useCompetitionRecord(competitionId)
  if (record.isPending) return null
  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />

  const competition = record.data.competition
  if (!canScoreRecord(person, competition)) {
    const reason =
      competitorEntry(person, competition)?.withdrawnAt != null
        ? withdrawnRefusal()
        : scoringRefusal(person, summary)
    return (
      <Refused title="You can't enter scores for this competition">
        {reason} Ask an organiser if you should be able to.
      </Refused>
    )
  }
  return children
}
