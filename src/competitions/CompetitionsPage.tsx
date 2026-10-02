// Every competition, with a way into each area the person may use
// (kanban/in-progress/app-shell-and-navigation.md WI-4).

import { Badge, Card, Group, Stack, Text, Title } from '@mantine/core'
import { useId } from 'react'
import { usePerson } from '../session/person'
import { AREA_LABEL, areasFor, isOrganiser, type Area, type CompetitionSummary } from '../shell/access'
import { ButtonLink } from '../shell/links'
import { LoadFailed, PageLoader } from '../shell/notices'
import { formatDates, localToday, orderCompetitions, whenIs } from './dates'
import { AREA_PATH, stateLabel } from './labels'
import { useCompetitions } from './useCompetitions'

export function CompetitionsPage() {
  const person = usePerson()
  const competitions = useCompetitions()

  return (
    <Stack gap="md">
      <Title order={1} size="h2">
        Competitions
      </Title>
      {competitions.isPending ? (
        <PageLoader label="Loading competitions…" />
      ) : competitions.isError ? (
        <LoadFailed error={competitions.error} onRetry={() => void competitions.refetch()} />
      ) : competitions.data.length === 0 ? (
        <Text c="dimmed">
          No competitions yet.
          {isOrganiser(person) && ' Creating one from Organise is on its way.'}
        </Text>
      ) : (
        orderCompetitions(competitions.data, localToday()).map((competition) => (
          <CompetitionCard
            key={competition.id.value}
            competition={competition}
            areas={areasFor(person, competition)}
            today={whenIs(competition, localToday()) === 'today'}
          />
        ))
      )}
    </Stack>
  )
}

function CompetitionCard({
  competition,
  areas,
  today,
}: {
  competition: CompetitionSummary
  areas: Area[]
  today: boolean
}) {
  const headingId = useId()
  const competitionId = competition.id.value ?? ''

  return (
    <Card component="article" aria-labelledby={headingId} withBorder radius="md" padding="md">
      <Stack gap={6}>
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="xs">
          <Title order={2} size="h4" id={headingId}>
            {competition.name}
          </Title>
          <Group gap={4} wrap="nowrap">
            {today && <Badge>Today</Badge>}
            <Badge variant="light" color="gray">
              {stateLabel(competition.state)}
            </Badge>
          </Group>
        </Group>
        <Text size="sm" c="dimmed">
          {competition.className} · {competition.location}
        </Text>
        <Text size="sm">{formatDates(competition.startDate, competition.endDate)}</Text>
        <Group gap="xs" mt={6}>
          {areas.map((area, index) => (
            <ButtonLink
              key={area}
              to={AREA_PATH[area]}
              params={{ competitionId }}
              size="sm"
              variant={index === 0 ? 'filled' : 'light'}
            >
              {AREA_LABEL[area]}
            </ButtonLink>
          ))}
        </Group>
      </Stack>
    </Card>
  )
}
