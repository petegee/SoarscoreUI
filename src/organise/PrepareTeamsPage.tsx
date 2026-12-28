// Set up · Teams & protection groups (director-prepare-and-draw.md WI-4):
// the competition's scoring teams and the protection groups the draw keeps
// apart. Neither is a settings page: every action here is already one
// immediate command (law 5), so there is no Save.

import { Divider, Stack } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import type { Schema } from '../api/client'
import { useCompetitionRecord, useRoster } from '../common/queries'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { ProtectionGroupsPanel } from './ProtectionGroupsPanel'
import { ScoringTeamsPanel } from './ScoringTeamsPanel'
import { PageTitle } from '../shell/headings'
import { NextStep } from './NextStep'

export function PrepareTeamsPage() {
  const { competitionId } = useParams({ strict: false })
  const person = usePerson()
  usePageTitle('Teams & protection groups')
  if (!isOrganiser(person)) return <OrganisersOnly />
  return (
    <Stack gap="lg">
      <Teams competitionId={competitionId ?? ''} personName={person.name} />
      <NextStep after="organise/teams" />
    </Stack>
  )
}

function Teams({ competitionId, personName }: { competitionId: string; personName: string | null }) {
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (record.isPending || roster.isPending) return <PageLoader label="Loading the teams…" />

  return (
    <TeamsLoaded
      competitionId={competitionId}
      competition={record.data.competition}
      roster={roster.data}
      personName={personName}
    />
  )
}

function TeamsLoaded({
  competitionId,
  competition,
  roster,
  personName,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  roster: Schema<'CompetitionRosterView'>
  personName: string | null
}) {
  return (
    <Stack gap="xl">
      <PageTitle>Teams &amp; protection groups</PageTitle>
      <ScoringTeamsPanel
        competitionId={competitionId}
        competition={competition}
        roster={roster}
        personName={personName}
      />
      <Divider />
      <ProtectionGroupsPanel competitionId={competitionId} competition={competition} roster={roster} />
    </Stack>
  )
}
