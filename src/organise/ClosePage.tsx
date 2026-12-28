// The Close section (director-shell-run-the-day.md WI-9): the final standings,
// read-only, then the pending ties and Finalise for the organiser. Close is
// where the CD declares the results (D7); Results keeps only a read-only
// "Finalised" banner through the shared Standings component.
//
// Once finalised, the same act is offered again when a tie-break outcome has
// been recorded since the declaration (close-re-finalise.md WI-3).

import { Stack, Text } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCompetitionRecord, useRoster } from '../common/queries'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { Standings } from '../common/Standings'
import { canReFinalise, latestFinalisation } from '../common/standings'
import { usePollInterval, usePendingTieBreaks } from '../common/queries'
import { FinaliseCompetition } from './FinaliseCompetition'
import { TieBreakOutcomes } from './TieBreakOutcomes'
import { PageTitle } from '../shell/headings'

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
  const reFinalise = finalisation !== undefined && canReFinalise(record.data.competition)

  return (
    <Stack gap="xl">
      <Stack gap="2xs">
        <PageTitle>Close</PageTitle>
        <Text size="sm" c="dimmed">
          The final standings, and the acts that make them a declared fact. The declared results stay the record's own,
          whatever changes after.
        </Text>
      </Stack>

      <Standings competitionId={competitionId} poll={poll} section />

      {(!finalisation || reFinalise) && (
        <FinaliseCompetition competitionId={competitionId} personName={personName} reFinalise={reFinalise} />
      )}

      <TieBreakOutcomes
        competitionId={competitionId}
        ties={ties.data?.ties ?? []}
        roster={roster.data.entries}
        personName={personName}
      />
    </Stack>
  )
}
