// Who may open the competitor's own-entry screens (competitor-shell.md WI-1,
// WI-6). `canEnterOwnScores` — a live competitor the policy admits (organisers
// included) — not the Score area's gate: that admits a non-competitor organiser
// to an empty list (canScoreRecord), but these screens are the person's own
// entries. Shows or refuses only; the engine authorises every command.

import type { ReactNode } from 'react'
import { useCompetitionRecord } from '../common/queries'
import { usePerson } from '../session/person'
import { canEnterOwnScores } from '../shell/access'
import { LoadFailed, PageLoader, Refused } from '../shell/notices'

export function EnterGate({ competitionId, children }: { competitionId: string; children: ReactNode }) {
  const person = usePerson()
  const record = useCompetitionRecord(competitionId)
  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (!record.data) return <PageLoader label="Loading your entries…" />
  if (!canEnterOwnScores(person, record.data.competition)) {
    return (
      <Refused title="Your own entries are for competitors">
        Only a live competitor the capture policy admits can enter their own scores here. Ask an organiser if you should
        be able to.
      </Refused>
    )
  }
  return children
}
