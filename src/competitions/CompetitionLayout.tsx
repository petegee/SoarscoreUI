// A competition's page: what it is, and links to the areas the person may use
// (app-shell-and-navigation.md WI-3). The area itself
// renders below, in the Outlet.

import { Group, Stack, Text, Title } from '@mantine/core'
import { Outlet, useParams } from '@tanstack/react-router'
import { usePerson } from '../session/person'
import { AREA_LABEL, areasFor, canEnterOwnScores, competitorEntry, isOrganiser, ownFirst } from '../shell/access'
import { enterRows, ownDrawnTaskRounds } from '../score/enterRows'
import { ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { TitleScope } from '../shell/pageTitle'
import { formatDates } from './dates'
import { AREA_PATH, competitionClassLabel } from './labels'
import { useCompetition } from './useCompetitions'
import { useClassDefinitions, useCompetitionRecord, useRecordings } from '../common/queries'

export function CompetitionLayout() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId' })
  const person = usePerson()
  const { competition, isPending, isError, error, refetch } = useCompetition(competitionId)
  // The `/competitions` summary carries no competitor list, so the frame and
  // the "Enter my scores" link need the full record — the same key the shell
  // reads (competitor-shell.md WI-5).
  const record = useCompetitionRecord(competitionId)
  const classes = useClassDefinitions({ enabled: competition !== undefined })
  // An organiser who also competes: the link goes once every own entry is recorded.
  const own = record.data?.competition
  const ownId = own ? competitorEntry(person, own)?.id.value : undefined
  const ownDrawn = own && ownId && isOrganiser(person) ? ownDrawnTaskRounds(own, ownId) : []
  const recordings = useRecordings(
    ownDrawn.map((d) => d.drawn.ref),
    30_000,
  )

  if (isPending) return <PageLoader label="Loading the competition…" />
  if (isError) return <LoadFailed error={error} onRetry={() => void refetch()} />
  if (!competition) return <NotFound what="competition" />

  const full = record.data?.competition
  const competitor = full !== undefined && ownFirst(person, full)
  const organiser = isOrganiser(person)
  // A live competitor the policy admits who is also an organiser keeps the
  // organiser frame (so not own-first) and reaches their own entries here.
  const allRecorded =
    full !== undefined &&
    ownId !== undefined &&
    ownDrawn.length > 0 &&
    recordings.every((r) => r.data !== undefined) &&
    enterRows(
      full,
      ownId,
      recordings.map((r) => r.data),
    ).pending.length === 0
  const enterOwn = full !== undefined && organiser && canEnterOwnScores(person, full) && !allRecorded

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
      {!competitor && (!organiser || enterOwn) && (
        <Group component="nav" aria-label="Competition areas" gap="xs">
          {!organiser &&
            areasFor(person, competition).map((area) => (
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
          {enterOwn && (
            <ButtonLink
              to="/competitions/$competitionId/enter"
              params={{ competitionId }}
              size="xs"
              variant="light"
              activeProps={{ variant: 'filled' }}
            >
              Enter my scores
            </ButtonLink>
          )}
        </Group>
      )}
      {/* Each area's page titles itself, then the competition (engineering-rigour.md WI-8). */}
      <TitleScope value={[competition.name]}>
        <Outlet />
      </TitleScope>
    </Stack>
  )
}
