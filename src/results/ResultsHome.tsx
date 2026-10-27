// The Results area (results-and-standings.md WI-4 to
// WI-10): the current standings with pending ties and anything changed since
// finalisation, team standings where there are any, and how much of each
// task-round is recorded. Organisers settle pending ties here
// (organiser-day-board.md WI-6). Everything is polled while the page is open.

import { Alert, Badge, Group, Loader, NavLink, Stack, Table, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCompetitionRecord, useRoster, useRecordings } from '../common/queries'
import { drawAccepted, drawnTaskRounds, isClosed, taskRoundLabel } from '../common/taskRounds'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { formatScore } from '../shell/formatScore'
import { ButtonLink, NavLinkLink } from '../shell/links'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { BIG_SCREEN_POLL_MS, usePendingTieBreaks, usePollInterval, useStandings, useTeamStandings } from './queries'
import { FinaliseCompetition } from './FinaliseCompetition'
import { RefusalNotice } from './RefusalNotice'
import { TieBreakOutcomes } from './TieBreakOutcomes'
import { scoreRefusal } from './refusals'
import { declaredText, latestFinalisation, settledBy, standingRows, teamRows, type StandingRow } from './standings'
import { recordedText, timeOf } from './text'

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const

export function ResultsHome() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/results' })
  const poll = usePollInterval()
  usePageTitle('Results')
  return (
    <Stack gap="xl">
      <Standings competitionId={competitionId} poll={poll} />
      <Teams competitionId={competitionId} poll={poll} />
      <Rounds competitionId={competitionId} poll={poll} />
    </Stack>
  )
}

function Standings({ competitionId, poll }: { competitionId: string; poll: number }) {
  const person = usePerson()
  const standings = useStandings(competitionId, poll)
  const ties = usePendingTieBreaks(competitionId, poll)
  const roster = useRoster(competitionId)
  const record = useCompetitionRecord(competitionId)
  const refusal = scoreRefusal(standings.error)
  const big = poll === BIG_SCREEN_POLL_MS
  const finalisation = latestFinalisation(record.data?.competition.finalisations)

  const heading = (
    <Group justify="space-between" align="center">
      <Title order={2} size="h3">
        Standings
      </Title>
      {finalisation && (standings.data?.scores.length ?? 0) > 0 && (
        <ButtonLink
          to="/competitions/$competitionId/results/detailed"
          params={{ competitionId }}
          variant="default"
          size="xs"
        >
          Detailed view
        </ButtonLink>
      )}
    </Group>
  )
  if (refusal) {
    return (
      <Stack gap="sm">
        {heading}
        <RefusalNotice
          refusal={refusal}
          competitionId={competitionId}
          params={record.data?.competition.adoptedRules.definition.parameters}
        />
      </Stack>
    )
  }
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (!standings.data) {
    if (standings.isError) return <LoadFailed error={standings.error} onRetry={() => void standings.refetch()} />
    return <PageLoader label="Loading the standings…" />
  }
  if (!roster.data) return <PageLoader label="Loading the standings…" />

  const rows = standingRows(standings.data.scores, roster.data.entries, ties.data?.ties ?? [], finalisation)
  const changed = rows.filter((row) => row.declared).length

  return (
    <Stack gap="sm">
      {heading}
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
      {!finalisation && isOrganiser(person) && (
        <FinaliseCompetition competitionId={competitionId} personName={person.name ?? null} />
      )}
      {isOrganiser(person) && (
        <TieBreakOutcomes
          competitionId={competitionId}
          ties={ties.data?.ties ?? []}
          roster={roster.data.entries}
          personName={person.name ?? null}
        />
      )}
      <Text size="xs" c="dimmed" aria-live="polite">
        {standings.isError
          ? `Couldn't refresh just now. Showing the standings from ${timeOf(standings.dataUpdatedAt)}.`
          : `Updated ${timeOf(standings.dataUpdatedAt)}.`}
      </Text>

      {finalisation && changed > 0 && (
        <Alert color="yellow" title="Changed since finalisation" role="group">
          {changed === 1 ? "1 pilot's result differs" : `${changed} pilots' results differ`} from what was declared. The
          declared results stand as published; the standings show what the record gives now.
        </Alert>
      )}

      {standings.data.scores.length === 0 ? (
        <Text c="dimmed">No results yet. Standings appear once scores are entered.</Text>
      ) : (
        <StandingsTable rows={rows} big={big} />
      )}
    </Stack>
  )
}

function StandingsTable({ rows, big }: { rows: StandingRow[]; big: boolean }) {
  return (
    <Table fz={big ? 'lg' : 'sm'} verticalSpacing={big ? 'sm' : 6} aria-label="Standings" style={NUMBERS}>
      <Table.Thead>
        <Table.Tr>
          <Table.Th w="3.5em">Place</Table.Th>
          <Table.Th>Pilot</Table.Th>
          <Table.Th ta="right">Score</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {rows.map((row) => (
          <Table.Tr key={row.competitorId}>
            <Table.Td fw={600}>{row.place}</Table.Td>
            <Table.Td>
              <Text inherit>{row.pilot}</Text>
              <PilotNotes row={row} />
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
        ))}
      </Table.Tbody>
    </Table>
  )
}

function PilotNotes({ row }: { row: StandingRow }) {
  return (
    <>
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
    </>
  )
}

function Teams({ competitionId, poll }: { competitionId: string; poll: number }) {
  const teams = useTeamStandings(competitionId, poll)
  const roster = useRoster(competitionId)
  // A refusal is the standings' to explain; loading never holds the page up.
  if (scoreRefusal(teams.error) || !teams.data || !roster.data) return null
  // A finalisation with no teams declares an empty list, not null.
  if (!teams.data.derived && !teams.data.declared?.length) return null

  const rows = teamRows(teams.data, roster.data.entries)
  return (
    <Stack gap="sm">
      <Title order={2} size="h3">
        Teams
      </Title>
      {!teams.data.derived && (
        <Text size="sm" c="dimmed">
          As declared at finalisation. Team classification is off now.
        </Text>
      )}
      <Table fz="sm" verticalSpacing={6} aria-label="Team standings" style={NUMBERS}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th w="3.5em">Place</Table.Th>
            <Table.Th>Team</Table.Th>
            <Table.Th ta="right">Total</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((row) => (
            <Table.Tr key={row.teamId}>
              <Table.Td fw={600}>{row.place}</Table.Td>
              <Table.Td>
                <Text inherit>{row.name}</Text>
                {row.counting.length > 0 && (
                  <Text size="xs" c="dimmed">
                    Counting: {row.counting.join(', ')}
                  </Text>
                )}
                {row.declared && (
                  <Text size="xs" c="yellow.8">
                    {declaredText(row.declared)}
                  </Text>
                )}
              </Table.Td>
              <Table.Td ta="right" fw={600}>
                {row.total === undefined ? '' : formatScore(row.total)}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Stack>
  )
}

function Rounds({ competitionId, poll }: { competitionId: string; poll: number }) {
  const record = useCompetitionRecord(competitionId)
  const competition = record.data?.competition
  const drawn = competition ? drawnTaskRounds(competition) : []
  const accepted = competition ? competition.phases.some((phase) => phase.draw.status === 'accepted') : false
  const recordings = useRecordings(accepted ? drawn.map((d) => d.ref) : [], poll)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (!competition) return null

  return (
    <Stack gap="sm">
      <Title order={2} size="h3">
        Rounds
      </Title>
      {drawn.length === 0 ? (
        <Text c="dimmed">No draw yet. Rounds appear once an organiser has made the draw.</Text>
      ) : (
        <>
          <Text size="sm" c="dimmed">
            How much of each round is recorded. Open one for its results.
          </Text>
          <Stack gap={0} component="nav" aria-label="Rounds">
            {drawn.map((d, index) => {
              const label = taskRoundLabel(competition, d)
              if (!drawAccepted(competition, d.ref.phaseOrdinal)) {
                // Not yet open, but still legible: Mantine's disabled fade is under 3:1 (engineering-rigour.md WI-8).
                return (
                  <NavLink
                    key={label}
                    label={label}
                    description="Draw waiting to be accepted"
                    disabled
                    aria-disabled
                    c="dimmed"
                    style={{ opacity: 1 }}
                  />
                )
              }
              const recording = recordings[index]
              return (
                <NavLinkLink
                  key={label}
                  to="/competitions/$competitionId/results/$phase/$round/$taskRound"
                  params={{
                    competitionId,
                    phase: String(d.ref.phaseOrdinal),
                    round: String(d.ref.roundOrdinal),
                    taskRound: String(d.ref.taskRoundOrdinal),
                  }}
                  label={label}
                  description={
                    recording?.data ? (
                      recordedText(recording.data)
                    ) : recording?.isError ? (
                      "Couldn't load what's recorded"
                    ) : (
                      <Loader size={12} />
                    )
                  }
                  rightSection={
                    isClosed(d.taskRound) ? (
                      <Badge color="gray" variant="light">
                        {d.taskRound.state === 'Annulled' ? 'Annulled' : 'Complete'}
                      </Badge>
                    ) : undefined
                  }
                />
              )
            })}
          </Stack>
        </>
      )}
    </Stack>
  )
}
