// The Results area (results-and-standings.md WI-4 to
// WI-10): the current standings with pending ties and anything changed since
// finalisation, team standings where there are any, and how much of each
// task-round is recorded. Read-only for everyone (director-shell-run-the-day.md
// WI-11): the organiser's controls moved to Run the day and Close.
// Everything is polled while the page is open.

import { Badge, Loader, NavLink, Stack, Table, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCompetitionRecord, useRoster, useRecordings } from '../common/queries'
import { drawAccepted, drawnTaskRounds, isClosed, taskRoundLabel } from '../common/taskRounds'
import { formatScore } from '../shell/formatScore'
import { NavLinkLink } from '../shell/links'
import { LoadFailed } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { usePollInterval } from '../common/queries'
import { useTeamStandings } from './queries'
import { scoreRefusal } from '../common/refusals'
import { Standings } from '../common/Standings'
import { declaredText, teamRows } from '../common/standings'
import { recordedText } from '../common/resultsText'

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const

export function ResultsHome() {
  const { competitionId } = useParams({ from: '/competitions/$competitionId/results' })
  const poll = usePollInterval()
  usePageTitle('Results')
  return (
    <Stack gap="xl">
      <Standings competitionId={competitionId} poll={poll} showRounds linkPilots />
      <Teams competitionId={competitionId} poll={poll} />
      <Rounds competitionId={competitionId} poll={poll} />
    </Stack>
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
