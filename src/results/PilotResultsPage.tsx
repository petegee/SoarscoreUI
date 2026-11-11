// A pilot's round-by-round breakdown (competitor-draw-and-standings.md WI-6;
// docs/jobs-to-be-done.md C6, C7): the pilot's name, current place and total,
// then one line per task-round they're drawn in, with the engine's raw and
// normalised score for their group, or why there is none. Read-only; any
// signed-in person may read results, so there is no competitor gate. **No
// scoresheet**: no dropped-score marking and no per-round totals (law 3) — the
// engine exposes neither, and adding scores is arithmetic. The engine's final
// total only.

import { Badge, Group, Loader, Stack, Table, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { type ReactNode } from 'react'
import type { Schema } from '../api/client'
import { useCompetitionRecord, usePollInterval, useRoster, useStandings } from '../common/queries'
import { metricName } from '../common/metricDisplay'
import { pickResult } from '../common/resultMetrics'
import { scoreRefusal } from '../common/refusals'
import { RefusalNotice } from '../common/RefusalNotice'
import { latestFinalisation, standingRows } from '../common/standings'
import { drawnTaskRounds, groupOf, taskRoundLabel, type DrawnTaskRound } from '../common/taskRounds'
import { explainLoadFailure } from '../shell/explainLoad'
import { formatScore } from '../shell/formatScore'
import { formatPlace } from '../shell/formatPlace'
import { AnchorLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { useTaskRoundResults } from './queries'

type TaskRoundQuery = ReturnType<typeof useTaskRoundResults>[number]

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const

export function PilotResultsPage() {
  const params = useParams({ from: '/competitions/$competitionId/results/pilot/$competitorId' })
  const { competitionId, competitorId } = params
  const poll = usePollInterval()
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)
  const standings = useStandings(competitionId, poll)

  const competition = record.data?.competition
  const entry = roster.data?.entries.find((candidate) => candidate.competitorRef.value === competitorId)
  usePageTitle(entry?.name, 'Results')

  const drawn = competition ? drawnTaskRounds(competition) : []
  const mine = drawn.filter((round) => groupOf(round.taskRound, competitorId) !== undefined)
  const results = useTaskRoundResults(
    mine.map((round) => round.ref),
    poll,
  )

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (!competition || !roster.data) return <PageLoader label="Loading the results…" />
  if (!entry) return <NotFound what="pilot" />

  const refusal = scoreRefusal(standings.error)
  if (!standings.data && standings.isError && !refusal) {
    return <LoadFailed error={standings.error} onRetry={() => void standings.refetch()} />
  }

  const finalisation = latestFinalisation(competition.finalisations)
  const rows = standings.data ? standingRows(standings.data.scores, roster.data.entries, [], finalisation) : []
  const pilotRow = rows.find((row) => row.competitorId === competitorId)

  return (
    <Stack gap="md">
      <AnchorLink to="/competitions/$competitionId/results" params={{ competitionId }} size="sm">
        ← Standings
      </AnchorLink>
      <Stack gap={2}>
        <Title order={2} size="h3">
          {entry.name}
        </Title>
        {refusal ? (
          <RefusalNotice
            refusal={refusal}
            competitionId={competitionId}
            params={competition.adoptedRules.definition.parameters}
          />
        ) : pilotRow ? (
          <Text style={NUMBERS}>
            {pilotRow.score === undefined
              ? 'No result yet'
              : `${formatPlace(pilotRow.place)} · ${formatScore(pilotRow.score)}`}
            {pilotRow.withdrawn && ' · Withdrawn'}
            {pilotRow.disqualified && ' · Disqualified'}
          </Text>
        ) : (
          <Text c="dimmed">No placing yet.</Text>
        )}
      </Stack>
      {mine.length === 0 ? (
        <Text c="dimmed">This pilot isn't drawn in any task-round.</Text>
      ) : (
        <>
          <Text size="sm" c="dimmed">
            One line per task-round they're drawn in. Raw is the points before normalising within the group; Score is
            after. No totals are added here.
          </Text>
          <Table fz="sm" verticalSpacing={6} aria-label="Pilot results" style={NUMBERS}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Task-round</Table.Th>
                <Table.Th w="5em">Group</Table.Th>
                <Table.Th>Result</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {mine.map((round, index) => (
                <PilotRound
                  key={`${round.ref.phaseOrdinal}.${round.ref.roundOrdinal}.${round.ref.taskRoundOrdinal}`}
                  drawn={round}
                  competition={competition}
                  competitorId={competitorId}
                  withdrawn={entry.withdrawn}
                  result={results[index]}
                />
              ))}
            </Table.Tbody>
          </Table>
        </>
      )}
    </Stack>
  )
}

function PilotRound({
  drawn,
  competition,
  competitorId,
  withdrawn,
  result,
}: {
  drawn: DrawnTaskRound
  competition: Schema<'Competition'>
  competitorId: string
  withdrawn: boolean
  result: TaskRoundQuery | undefined
}) {
  const group = groupOf(drawn.taskRound, competitorId)
  const groupId = group?.id.value
  const scores = result?.data?.find((candidate) => candidate.groupRef.value === groupId)
  const mine = pickResult(scores?.results.filter((score) => score.competitorRef.value === competitorId))
  const refusal = scoreRefusal(result?.error)

  let body: ReactNode
  if (!result || result.isPending) {
    body = <Loader size={14} />
  } else if (refusal) {
    // A score read refused by design is a state, not a failure.
    body = <Text c="dimmed">{refusal.waiting}</Text>
  } else if (result.isError) {
    // An `auth.*` (or other) refusal: the engine authorises every read.
    body = <Text c="dimmed">{explainLoadFailure(result.error)}</Text>
  } else if (mine && mine.state === 'Valid') {
    body = (
      <>
        <Text inherit>
          Raw {formatScore(mine.preNormalisationScore)} · Score {formatScore(mine.rawScore)}
        </Text>
        {mine.awaitingCapture.map((pending) => (
          <Text key={`${pending.flightSequence}-${pending.awaitedMetric}`} size="xs" c="orange">
            Waiting for {metricName(pending.awaitedMetric).toLowerCase()} on flight {pending.flightSequence}
          </Text>
        ))}
        {mine.warnings.map((warning) => (
          <Text key={warning.code} size="xs" c="orange">
            {warning.message}
          </Text>
        ))}
      </>
    )
  } else if (withdrawn) {
    body = (
      <Text inherit c="dimmed">
        Withdrawn
      </Text>
    )
  } else if (!mine) {
    body = (
      <Text inherit c="dimmed">
        Not recorded
      </Text>
    )
  } else {
    body = (
      <Text inherit c="dimmed">
        No result
      </Text>
    )
  }

  const closed = drawn.taskRound.state === 'Complete' || drawn.taskRound.state === 'Annulled'
  return (
    <Table.Tr>
      <Table.Td>
        <Group gap="xs" wrap="nowrap">
          <Text inherit fw={600}>
            {taskRoundLabel(competition, drawn)}
          </Text>
          <Badge color={closed ? 'gray' : 'orange'} variant="light" size="sm">
            {drawn.taskRound.state}
          </Badge>
        </Group>
      </Table.Td>
      <Table.Td>{group ? `Group ${group.ordinal}` : ''}</Table.Td>
      <Table.Td>{body}</Table.Td>
    </Table.Tr>
  )
}
