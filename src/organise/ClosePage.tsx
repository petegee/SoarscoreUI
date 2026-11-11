// The Close section (director-shell-run-the-day.md WI-9): the final standings,
// read-only, then the pending ties and Finalise for the organiser. Close is
// where the CD declares the results (D7); Results keeps only a read-only
// "Finalised" banner through the shared Standings component.
//
// Re-finalising after a new tie-break outcome is not built here: today's
// "Finalise while not finalised" moves unchanged, and
// `close-re-finalise.md` raises the rest.

import { Stack, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCompetitionRecord, useRoster } from '../common/queries'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { Standings } from '../common/Standings'
import { latestFinalisation } from '../common/standings'
import { usePollInterval, usePendingTieBreaks } from '../common/queries'
import { FinaliseCompetition } from './FinaliseCompetition'
import { TieBreakOutcomes } from './TieBreakOutcomes'

export function ClosePage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/organise/close' })
  const person = usePerson()
  usePageTitle('Close')
  if (!isOrganiser(person)) return <OrganisersOnly />
  return <Close competitionId={competitionId} personName={person.name ?? null} />
}

function Close({ competitionId, personName }: { competitionId: string; personName: string | null }) {
  const poll = usePollInterval()
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)
  const ties = usePendingTieBreaks(competitionId, poll)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (record.isPending || roster.isPending) return <PageLoader label="Loading the close…" />

  const finalisation = latestFinalisation(record.data.competition.finalisations)

  return (
    <Stack gap="xl">
      <Stack gap={4}>
        <Title order={2} size="h3">
          Close
        </Title>
        <Text size="sm" c="dimmed">
          The final standings, and the acts that make them a declared fact. The declared results stay the record's own,
          whatever changes after.
        </Text>
      </Stack>

      <Standings competitionId={competitionId} poll={poll} />

      {!finalisation && <FinaliseCompetition competitionId={competitionId} personName={personName} />}

      <TieBreakOutcomes
        competitionId={competitionId}
        ties={ties.data?.ties ?? []}
        roster={roster.data.entries}
        personName={personName}
      />
    </Stack>
  )
}
