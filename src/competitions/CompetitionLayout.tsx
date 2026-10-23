// A competition's page: what it is, and links to the areas the person may use
// (app-shell-and-navigation.md WI-3). The area itself
// renders below, in the Outlet.

import { Group, Stack, Text, Title } from '@mantine/core'
import { Outlet, useParams } from '@tanstack/react-router'
import { usePerson } from '../session/person'
import { AREA_LABEL, areasFor } from '../shell/access'
import { ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { TitleScope } from '../shell/pageTitle'
import { formatDates } from './dates'
import { AREA_PATH, competitionClassLabel } from './labels'
import { useCompetition } from './useCompetitions'
import { useClassDefinitions } from '../common/queries'

export function CompetitionLayout() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId' })
  const person = usePerson()
  const { competition, isPending, isError, error, refetch } = useCompetition(competitionId)
  const classes = useClassDefinitions({ enabled: competition !== undefined })

  if (isPending) return <PageLoader label="Loading the competition…" />
  if (isError) return <LoadFailed error={error} onRetry={() => void refetch()} />
  if (!competition) return <NotFound what="competition" />

  return (
    <Stack gap="md">
      <Stack gap={2}>
        <Title order={1} size="h2">
          {competition.name}
        </Title>
        <Text size="sm" c="dimmed">
          {competitionClassLabel(competition, classes.data)} · {competition.location} ·{' '}
          {formatDates(competition.startDate, competition.endDate)}
        </Text>
      </Stack>
      <Group component="nav" aria-label="Competition areas" gap="xs">
        {areasFor(person, competition).map((area) => (
          <ButtonLink
            key={area}
            to={AREA_PATH[area]}
            params={{ competitionId }}
            size="xs"
            variant="default"
            activeProps={{ variant: 'filled' }}
          >
            {AREA_LABEL[area]}
          </ButtonLink>
        ))}
      </Group>
      {/* Each area's page titles itself, then the competition (engineering-rigour.md WI-8). */}
      <TitleScope value={[competition.name]}>
        <Outlet />
      </TitleScope>
    </Stack>
  )
}
