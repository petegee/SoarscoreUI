// The app's landing (competitor-shell.md WI-2). Opening the app goes straight
// to the Enter tab of today's competition the person is a live competitor in
// ("own-first"), remembering the choice on the device when there is more than
// one (WI-3). With none, it is the competitions list.
//
// "Today's, entered in" is a fold, not a read: `/competitions` carries no
// competitor list, so each of today's records is read once (the same
// `/competition` key the competition's own pages read) and checked with
// `ownFirst`. The payload cost is recorded in kanban/tech-debt.md.

import { Card, Group, Stack, Text, Title } from '@mantine/core'
import { useQueries } from '@tanstack/react-query'
import { Navigate } from '@tanstack/react-router'
import { useEffect, useMemo } from 'react'
import { useEngine } from '../api/engine'
import { reads } from '../common/queries'
import { usePerson } from '../session/person'
import { ownFirst, type CompetitionSummary } from '../shell/access'
import { ButtonLink } from '../shell/links'
import { PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { rememberedCompetition, rememberCompetition } from '../shell/preferences'
import { CompetitionsPage } from './CompetitionsPage'
import { localToday, whenIs } from './dates'
import { useCompetitions } from './useCompetitions'

const competitionId = (competition: CompetitionSummary) => competition.id.value ?? ''

export function LandingPage() {
  usePageTitle('Competitions')
  const person = usePerson()
  const engine = useEngine()
  const competitions = useCompetitions()

  const today = useMemo(
    () => (competitions.data ?? []).filter((c) => whenIs(c, localToday()) === 'today'),
    [competitions.data],
  )
  const records = useQueries({
    queries: today.map((c) => reads.competition(engine, competitionId(c))),
  })

  // Today's competitions the person is own-first for, in the list's order.
  const own = today.filter((_, index) => {
    const record = records[index]?.data?.competition
    return record ? ownFirst(person, record) : false
  })

  // The remembered choice only counts while it is still one of today's; else
  // the single one is taken, or the person chooses.
  const remembered = rememberedCompetition()
  const target =
    own.length === 1 ? own[0] : own.length > 1 ? own.find((c) => competitionId(c) === remembered) : undefined

  useEffect(() => {
    if (target) rememberCompetition(competitionId(target))
  }, [target])

  if (competitions.isPending || records.some((r) => r.isPending)) {
    return <PageLoader label="Finding today's competition…" />
  }

  if (target) {
    return (
      <Navigate to="/competitions/$competitionId/enter" params={{ competitionId: competitionId(target) }} replace />
    )
  }

  if (own.length > 1) return <ChooseToday own={own} remembered={remembered} />

  return <CompetitionsPage />
}

/** More than one of today's competitions: choose once, remembered on the device. */
function ChooseToday({ own, remembered }: { own: CompetitionSummary[]; remembered: string | undefined }) {
  const ordered = useMemo(() => {
    const rememberedFirst = own.filter((c) => competitionId(c) === remembered)
    return [...rememberedFirst, ...own.filter((c) => competitionId(c) !== remembered)]
  }, [own, remembered])

  return (
    <Stack gap="md">
      <Title order={1} size="h2">
        Which competition today?
      </Title>
      <Text size="sm" c="dimmed">
        You're entered in more than one today. This device will remember your choice.
      </Text>
      <Stack gap="sm">
        {ordered.map((competition) => (
          <Card key={competitionId(competition)} withBorder radius="md" padding="md">
            <Stack gap={6}>
              <Text fw={600}>{competition.name}</Text>
              <Text size="sm" c="dimmed">
                {competition.location}
              </Text>
              <Group>
                <ButtonLink
                  to="/competitions/$competitionId/enter"
                  params={{ competitionId: competitionId(competition) }}
                  onClick={() => rememberCompetition(competitionId(competition))}
                  aria-label={`Enter my scores for ${competition.name}`}
                >
                  Enter my scores
                </ButtonLink>
              </Group>
            </Stack>
          </Card>
        ))}
      </Stack>
      <Group>
        <ButtonLink variant="default" to="/competitions">
          See all competitions
        </ButtonLink>
      </Group>
    </Stack>
  )
}
