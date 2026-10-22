// The engine's result for a pilot's entry, as confirmation
// (score-capture.md WI-8). Every figure is the engine's,
// shown by the UI-wide display rule (law 3): nothing here adds, scales or
// compares scores.

import { Alert, Badge, Card, Group, Loader, Stack, Table, Text } from '@mantine/core'
import type { Schema } from '../api/client'
import { formatScore } from '../shell/formatScore'
import { metricName } from '../common/metricDisplay'
import type { TaskRoundRef } from '../common/taskRounds'
import { explainScoreReadFailure } from './explainCapture'
import { useGroupResult } from './queries'

type Result = Schema<'CompetitorTaskResultView'>

export function EntryResult({
  at,
  groupId,
  competitorId,
}: {
  at: TaskRoundRef
  groupId: string
  competitorId: string
}) {
  const result = useGroupResult(at, groupId, true)

  if (result.isPending) {
    return (
      <Group gap="xs">
        <Loader size="xs" />
        <Text size="sm" c="dimmed">
          Loading SoarScore's result…
        </Text>
      </Group>
    )
  }
  if (result.isError) {
    return (
      <Alert color="yellow" role="group" title="No result to show">
        {explainScoreReadFailure(result.error)}
      </Alert>
    )
  }

  const mine = result.data.flatMap((group) => group.results).filter((r) => r.competitorRef.value === competitorId)
  if (mine.length === 0) return null
  return (
    <Stack gap="sm">
      {mine.map((r, index) => (
        <ResultCard key={index} result={r} />
      ))}
    </Stack>
  )
}

function ResultCard({ result }: { result: Result }) {
  return (
    <Card withBorder padding="sm" role="region" aria-label="SoarScore's result">
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap">
          <Text fw={600}>
            SoarScore's result{result.role !== 'Original' && ` (${result.role.toLowerCase()} entry)`}
          </Text>
          {result.state === 'Valid' ? (
            <Badge color="green" variant="light">
              Scored
            </Badge>
          ) : (
            <Badge color="gray" variant="light">
              No result
            </Badge>
          )}
        </Group>

        {/* The engine's `rawScore` is the score after normalising within the
            group (ScoreTaskRound.cs, CompetitorTaskResultView); the score
            before normalising is `preNormalisationScore`. */}
        {result.state === 'Valid' && (
          <Text size="sm">
            Score <strong>{formatScore(result.rawScore)}</strong> · before normalising in the group{' '}
            <strong>{formatScore(result.preNormalisationScore)}</strong>
          </Text>
        )}

        {result.awaitingCapture.map((pending) => (
          <Text key={`${pending.flightSequence}-${pending.awaitedMetric}`} size="sm" c="orange">
            Waiting for {metricName(pending.awaitedMetric).toLowerCase()} on flight {pending.flightSequence}.
          </Text>
        ))}
        {result.warnings.map((warning) => (
          <Text key={warning.code} size="sm" c="orange">
            {warning.message}
          </Text>
        ))}

        {result.flights.map((flight) => (
          <Stack key={flight.sequence} gap={2}>
            <Text size="sm" fw={500}>
              Flight {flight.sequence}
            </Text>
            <Table fz="sm" verticalSpacing={2} aria-label={`Flight ${flight.sequence} scoring`}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Scored on</Table.Th>
                  <Table.Th ta="right">Read</Table.Th>
                  <Table.Th ta="right">Points</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {flight.terms.map((term) => (
                  <Table.Tr key={term.termIndex}>
                    {/* eslint-disable-next-line no-restricted-syntax -- law 3: numbers the term's label from 1; not score arithmetic */}
                    <Table.Td>{term.metricRef ? metricName(term.metricRef) : `Term ${term.termIndex + 1}`}</Table.Td>
                    <Table.Td ta="right">{term.metricRef ? term.metricConsumed : ''}</Table.Td>
                    <Table.Td ta="right">{formatScore(term.points)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Stack>
        ))}

        <Text size="xs" c="dimmed">
          Provisional: it changes as the rest of the group is recorded. The flights shown are the ones the
          task scores.
        </Text>
      </Stack>
    </Card>
  )
}
