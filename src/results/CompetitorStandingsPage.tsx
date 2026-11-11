// The competitor's own standings (competitor-draw-and-standings.md WI-4, WI-5;
// docs/jobs-to-be-done.md C6, C8): the engine's standings, opened at the
// person's row with a pinned bar keeping their place, total and the live field
// size in view. A team toggle appears when they're in a scoring team. Every
// place, score and total is the engine's (law 3); the page adds only the
// person's highlight, the ordinal suffix and the links. Read-only, no
// commands.

import { Badge, Button, Group, SegmentedControl, Stack, Table, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { useCompetitionRecord, usePendingTieBreaks, usePollInterval, useRoster, useStandings } from '../common/queries'
import {
  declaredText,
  latestFinalisation,
  settledBy,
  standingRows,
  teamRows,
  type StandingRow,
  type TeamRow,
} from '../common/standings'
import { timeOf } from '../common/resultsText'
import { scoreRefusal } from '../common/refusals'
import { RefusalNotice } from '../common/RefusalNotice'
import { usePerson } from '../session/person'
import { competitorEntry, isLiveCompetitor } from '../shell/access'
import { formatScore } from '../shell/formatScore'
import { formatPlace } from '../shell/formatPlace'
import { AnchorLink, ButtonLink } from '../shell/links'
import { LoadFailed, PageLoader, Refused } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { useTeamStandings } from './queries'

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const

export function CompetitorStandingsPage() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/standings' })
  const poll = usePollInterval()
  const person = usePerson()
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)
  const standings = useStandings(competitionId, poll)
  const ties = usePendingTieBreaks(competitionId, poll)
  const teams = useTeamStandings(competitionId, poll)
  const [view, setView] = useState<'individual' | 'teams'>('individual')
  usePageTitle('Standings')

  const competition = record.data?.competition
  const competitorId = competition ? competitorEntry(person, competition)?.id.value : undefined
  const membership = competition?.scoringTeamMemberships?.find((m) => m.competitorRef.value === competitorId)
  const hasTeams = membership !== undefined && (teams.data?.derived != null || (teams.data?.declared?.length ?? 0) > 0)
  const finalisation = latestFinalisation(competition?.finalisations)
  const refusal = scoreRefusal(standings.error)

  // The person's row, scrolled to once when the rows first appear and the page
  // is still at the top, so a restored back-navigation is left alone (WI-5).
  const personRowRef = useRef<HTMLTableRowElement>(null)
  const myTeamRowRef = useRef<HTMLTableRowElement>(null)
  const scrolledRef = useRef(false)

  const rows =
    standings.data && roster.data
      ? standingRows(standings.data.scores, roster.data.entries, ties.data?.ties ?? [], finalisation)
      : []
  const personRow = rows.find((row) => row.competitorId === competitorId)
  // The live field size: a count of competitors, excluding the withdrawn, not a
  // score (law 3).
  const fieldSize = rows.filter((row) => !row.withdrawn).length

  useEffect(() => {
    if (scrolledRef.current || !personRow) return
    scrolledRef.current = true
    if (window.scrollY === 0) personRowRef.current?.scrollIntoView({ block: 'center' })
  }, [personRow])

  const scrollToPerson = () => personRowRef.current?.scrollIntoView({ block: 'center' })
  const scrollToMyTeam = () => myTeamRowRef.current?.scrollIntoView({ block: 'center' })

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />

  const heading = (
    <Group justify="space-between" align="center">
      <Title order={2} size="h3">
        Standings
      </Title>
      <ButtonLink to="/competitions/$competitionId/results" params={{ competitionId }} variant="default" size="xs">
        Full results
      </ButtonLink>
    </Group>
  )

  if (refusal) {
    return (
      <Stack gap="sm">
        {heading}
        <RefusalNotice
          refusal={refusal}
          competitionId={competitionId}
          params={competition?.adoptedRules.definition.parameters}
        />
      </Stack>
    )
  }
  if (!standings.data || !roster.data || !competition) {
    if (standings.isError) {
      return <LoadFailed error={standings.error} onRetry={() => void standings.refetch()} />
    }
    return <PageLoader label="Loading the standings…" />
  }

  if (!isLiveCompetitor(person, competition)) {
    return (
      <Refused title="No standing for you here">
        You aren't entered in this competition (or you've withdrawn), so there's no placing of yours.{' '}
        <AnchorLink to="/competitions/$competitionId/results" params={{ competitionId }}>
          See the full standings
        </AnchorLink>
        .
      </Refused>
    )
  }

  const teamRowsShown = teams.data ? teamRows(teams.data, roster.data.entries) : []
  const myTeam = membership ? teamRowsShown.find((team) => team.teamId === membership.teamRef.value) : undefined

  return (
    <Stack gap="sm">
      {heading}
      {membership && teams.isError && (
        <Text size="xs" c="dimmed">
          Couldn't load the team standings just now.
        </Text>
      )}
      {hasTeams && (
        <SegmentedControl
          value={view}
          onChange={(value) => setView(value === 'teams' ? 'teams' : 'individual')}
          data={[
            { label: 'Individual', value: 'individual' },
            { label: 'Teams', value: 'teams' },
          ]}
        />
      )}
      {view === 'individual' ? (
        <>
          <PersonBar text={personRow ? barText(personRow, fieldSize) : 'You: no result yet'} onTap={scrollToPerson} />
          <StandingsHeader
            finalisation={finalisation}
            updatedAt={standings.dataUpdatedAt}
            isError={standings.isError}
          />
          {standings.data.scores.length === 0 ? (
            <Text c="dimmed">No results yet. Standings appear once scores are entered.</Text>
          ) : (
            <StandingsTable
              rows={rows}
              competitorId={competitorId}
              competitionId={competitionId}
              personRowRef={personRowRef}
            />
          )}
        </>
      ) : (
        <>
          <PersonBar
            text={myTeam ? teamBarText(myTeam, teamRowsShown.length) : 'Your team: no result yet'}
            onTap={scrollToMyTeam}
            returnTo="your team"
          />
          {teamRowsShown.length === 0 ? (
            <Text c="dimmed">No team standings yet.</Text>
          ) : (
            <TeamsTable rows={teamRowsShown} myTeamId={membership?.teamRef.value} myTeamRowRef={myTeamRowRef} />
          )}
        </>
      )}
    </Stack>
  )
}

/** The pinned bar: keeps the person's place and total in view; tapping returns to their row. */
function PersonBar({ text, onTap, returnTo = 'your row' }: { text: string; onTap: () => void; returnTo?: string }) {
  return (
    <Button
      variant="light"
      fullWidth
      onClick={onTap}
      style={{
        position: 'sticky',
        // Stick below the app header, not under it (Mantine sets this on the shell).
        top: 'var(--app-shell-header-offset, 0rem)',
        zIndex: 1,
        fontVariantNumeric: 'tabular-nums',
      }}
      aria-label={`${text}. Return to ${returnTo}.`}
    >
      {text}
    </Button>
  )
}

function StandingsHeader({
  finalisation,
  updatedAt,
  isError,
}: {
  finalisation: ReturnType<typeof latestFinalisation>
  updatedAt: number
  isError: boolean
}) {
  return (
    <Stack gap={4}>
      {finalisation ? (
        <Text size="sm">
          Finalised {new Date(finalisation.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}{' '}
          by {finalisation.by}.
        </Text>
      ) : (
        <Group gap={6}>
          <Badge color="orange" variant="light">
            Provisional
          </Badge>
          <Text size="sm">As recorded so far. Places change as scores come in.</Text>
        </Group>
      )}
      <Text size="xs" c="dimmed" aria-live="polite">
        {isError
          ? `Couldn't refresh just now. Showing the standings from ${timeOf(updatedAt)}.`
          : `Updated ${timeOf(updatedAt)}.`}
      </Text>
    </Stack>
  )
}

function StandingsTable({
  rows,
  competitorId,
  competitionId,
  personRowRef,
}: {
  rows: StandingRow[]
  competitorId: string | undefined
  competitionId: string
  personRowRef: RefObject<HTMLTableRowElement | null>
}) {
  return (
    <Table fz="sm" verticalSpacing={6} aria-label="Standings" style={NUMBERS}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="3.5em">Place</Table.Th>
          <Table.Th>Pilot</Table.Th>
          <Table.Th ta="right">Score</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((row) => {
          const mine = row.competitorId === competitorId
          return (
            <Table.Tr
              key={row.competitorId}
              ref={mine ? personRowRef : undefined}
              bg={mine ? 'var(--mantine-color-blue-light)' : undefined}
            >
              <Table.Td fw={600}>{row.place}</Table.Td>
              <Table.Td>
                <AnchorLink
                  to="/competitions/$competitionId/results/pilot/$competitorId"
                  params={{ competitionId, competitorId: row.competitorId }}
                  fw={mine ? 700 : undefined}
                >
                  {row.pilot}
                  {mine && ' (you)'}
                </AnchorLink>
                {row.disqualified && (
                  <Text size="xs" c="red">
                    Disqualified
                  </Text>
                )}
                {row.withdrawn && row.score !== undefined && (
                  <Text size="xs" c="dimmed">
                    Withdrawn
                  </Text>
                )}
                {row.tie && (
                  <Text size="xs" c="orange">
                    Tie for ={row.tie.sharedPlace}, to be settled by {settledBy(row.tie.directive)}
                  </Text>
                )}
                {row.declared && (
                  <Text size="xs" c="yellow.8">
                    {declaredText(row.declared)}
                  </Text>
                )}
              </Table.Td>
              <Table.Td ta="right" fw={row.score === undefined ? undefined : 600}>
                {row.score === undefined ? (
                  <Text inherit c="dimmed">
                    {row.withdrawn ? 'Withdrawn' : 'No result yet'}
                  </Text>
                ) : (
                  formatScore(row.score)
                )}
              </Table.Td>
            </Table.Tr>
          )
        })}
      </Table.Tbody>
    </Table>
  )
}

function TeamsTable({
  rows,
  myTeamId,
  myTeamRowRef,
}: {
  rows: TeamRow[]
  myTeamId: string | undefined
  myTeamRowRef: RefObject<HTMLTableRowElement | null>
}) {
  return (
    <Table fz="sm" verticalSpacing={6} aria-label="Team standings" style={NUMBERS}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="3.5em">Place</Table.Th>
          <Table.Th>Team</Table.Th>
          <Table.Th ta="right">Total</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((row) => {
          const mine = row.teamId === myTeamId
          return (
            <Table.Tr
              key={row.teamId}
              ref={mine ? myTeamRowRef : undefined}
              bg={mine ? 'var(--mantine-color-blue-light)' : undefined}
            >
              <Table.Td fw={600}>{row.place}</Table.Td>
              <Table.Td>
                <Text inherit fw={mine ? 700 : undefined}>
                  {row.name}
                  {mine && ' (your team)'}
                </Text>
                {row.counting.length > 0 && (
                  <Text size="xs" c="dimmed">
                    Counting: {row.counting.join(', ')}
                  </Text>
                )}
              </Table.Td>
              <Table.Td ta="right" fw={600}>
                {row.total === undefined ? '' : formatScore(row.total)}
              </Table.Td>
            </Table.Tr>
          )
        })}
      </Table.Tbody>
    </Table>
  )
}

/** The pinned bar's words from the person's row: place, live field size and total. */
function barText(row: StandingRow, fieldSize: number): string {
  if (row.score === undefined) return 'You: No result yet'
  const place = row.place ? formatPlace(row.place) : 'no place'
  return `You: ${place} of ${fieldSize} · ${formatScore(row.score)}`
}

/** The team bar's words: the person's team's place and total. */
function teamBarText(row: TeamRow, fieldSize: number): string {
  const prefix = `Your team: ${formatPlace(row.place)} of ${fieldSize}`
  return row.total === undefined ? prefix : `${prefix} · ${formatScore(row.total)}`
}
