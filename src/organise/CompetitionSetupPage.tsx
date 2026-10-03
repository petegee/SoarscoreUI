// A competition's Organise area: setting it up before the draw
// (kanban/in-progress/competition-setup.md). Parameters, instruments, teams,
// the draw and the day's running join it as their stories land.

import { Divider, Stack } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { CapturePolicyPanel } from './CapturePolicyPanel'
import { FieldPanel } from './FieldPanel'
import { useCompetitionRecord, useRoster } from './queries'

export function CompetitionSetupPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/organise' })
  const person = usePerson()
  if (!isOrganiser(person)) return <OrganisersOnly />
  return <CompetitionSetup competitionId={competitionId} />
}

function CompetitionSetup({ competitionId }: { competitionId: string }) {
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (record.isPending || roster.isPending) return <PageLoader label="Loading the setup…" />

  const { competition } = record.data
  return (
    <Stack gap="xl">
      <FieldPanel competitionId={competitionId} competition={competition} roster={roster.data} />
      <Divider />
      <CapturePolicyPanel competitionId={competitionId} competition={competition} roster={roster.data} />
    </Stack>
  )
}
