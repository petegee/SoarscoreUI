// One task-round's results, group by group in draw order (WI-10 lifted from
// results-and-standings.md WI-6 so both the Results task-round page and the Run
// the day detail render them the same way). Each pilot's score is the engine's
// as it arrives, with the engine's group winner marked. Never sorted by score:
// that would be a placing the engine didn't give (law 3).

import { Badge, Group, Stack, Table, Text } from '@mantine/core'
import type { Schema } from '../api/client'
import { formatConsumed, metricName } from './metricDisplay'
import { detailValuesForMetric } from './resultMetrics'
import type { TaskDefinition } from './taskRounds'
import { formatScore } from '../shell/formatScore'
import { pilotName } from './standings'

type GroupScore = Schema<'GroupScoreView'>
type Result = Schema<'CompetitorTaskResultView'>
type RosterEntry = Schema<'CompetitionRosterEntry'>
type MetricDefinition = Schema<'MetricDefinition'>

const NUMBERS = { fontVariantNumeric: 'tabular-nums' } as const

export function GroupResults({
  title,
  members,
  scores,
  byId,
  task,
  metrics,
  metricRefs,
}: {
  title: string
  members: string[]
  scores: GroupScore | undefined
  byId: Map<string, RosterEntry>
  task: TaskDefinition | undefined
  metrics: MetricDefinition[]
  metricRefs: string[]
}) {
  const allResults = scores?.results ?? []
  // A dummy is a placeholder, not a pilot: shown last, greyed, for reference only.
  const dummyResults = allResults.filter((r) => r.referenceOnly)
  const results = allResults.filter((r) => !r.referenceOnly)
  const resultsOf = (id: string) => results.filter((r) => r.competitorRef.value === id)
  // Anyone the engine scored here who isn't drawn in the group (a filler), after the drawn pilots.
  const others = [...new Set(results.map((r) => r.competitorRef.value ?? ''))].filter((id) => !members.includes(id))
  const winner = scores?.winnerRef?.value
  const byName = new Map(metrics.map((m) => [m.name, m]))

  return (
    <Stack gap={4}>
      <Group gap="xs">
        <Text size="sm" fw={600}>
          {title}
        </Text>
        {scores?.isAnnulled && (
          <Badge color="gray" variant="light" size="sm">
            Annulled
          </Badge>
        )}
        {scores?.awaitingDummy && (
          <Badge color="orange" variant="light" size="sm">
            Waiting for the dummy's flight
          </Badge>
        )}
      </Group>
      <Table.ScrollContainer minWidth={600}>
        <Table fz="sm" verticalSpacing={6} aria-label={title} style={NUMBERS}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Pilot</Table.Th>
              {metricRefs.map((ref) => (
                <Table.Th key={ref} ta="right">
                  {metricName(ref)}
                </Table.Th>
              ))}
              <Table.Th ta="right">Raw</Table.Th>
              <Table.Th ta="right">Score</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {[...members, ...others].flatMap((id) => {
              const entry = byId.get(id)
              const mine = resultsOf(id)
              if (mine.length === 0) {
                return [
                  <Table.Tr key={id}>
                    <Table.Td>{pilotName(entry)}</Table.Td>
                    {metricRefs.map((ref) => (
                      <Table.Td key={ref} ta="right">
                        <Text inherit c="dimmed">
                          —
                        </Text>
                      </Table.Td>
                    ))}
                    <Table.Td colSpan={2} ta="right">
                      <Text inherit c="dimmed">
                        {entry?.withdrawn ? 'Withdrawn' : 'Not recorded'}
                      </Text>
                    </Table.Td>
                  </Table.Tr>,
                ]
              }
              return mine.map((r) => (
                <ResultRow
                  key={`${id}-${r.role}`}
                  result={r}
                  pilot={pilotName(entry)}
                  winner={winner === id}
                  task={task}
                  metricRefs={metricRefs}
                  byName={byName}
                />
              ))
            })}
            {dummyResults.map((r, i) => (
              <ResultRow
                key={`dummy-${r.label ?? i}`}
                result={r}
                pilot={r.label ?? 'Dummy'}
                winner={false}
                task={task}
                metricRefs={metricRefs}
                byName={byName}
              />
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Stack>
  )
}

function ResultRow({
  result,
  pilot,
  winner,
  task,
  metricRefs,
  byName,
}: {
  result: Result
  pilot: string
  winner: boolean
  task: TaskDefinition | undefined
  metricRefs: string[]
  byName: Map<string, MetricDefinition>
}) {
  const valid = result.state === 'Valid'
  const multiFlight = result.flights.length > 1
  return (
    <Table.Tr c={result.referenceOnly ? 'dimmed' : undefined}>
      <Table.Td>
        <Group gap={6} wrap="nowrap">
          <Text inherit>
            {pilot}
            {!result.referenceOnly && result.role !== 'Original' && ` (${result.role.toLowerCase()} entry)`}
          </Text>
          {result.referenceOnly && (
            <Badge color="gray" variant="light" size="sm">
              Reference only
            </Badge>
          )}
          {winner && (
            <Badge color="green" variant="light" size="sm">
              Winner
            </Badge>
          )}
        </Group>
        {result.awaitingCapture.map((pending) => (
          <Text key={`${pending.flightSequence}-${pending.awaitedMetric}`} size="xs" c="orange">
            Waiting for {metricName(pending.awaitedMetric).toLowerCase()} on flight {pending.flightSequence}
          </Text>
        ))}
        {result.warnings.map((warning) => (
          <Text key={warning.code} size="xs" c="orange">
            {warning.message}
          </Text>
        ))}
      </Table.Td>
      {metricRefs.map((ref) => {
        const values = detailValuesForMetric(task, result, ref)
        return (
          <Table.Td key={ref} ta="right">
            {values.length === 0 ? (
              <Text inherit c="dimmed">
                —
              </Text>
            ) : (
              values
                .map(
                  (v) => `${multiFlight ? `F${v.sequence} ` : ''}${formatConsumed(byName.get(ref), ref, v.consumed)}`,
                )
                .join(' · ')
            )}
          </Table.Td>
        )
      })}
      {valid ? (
        <>
          <Table.Td ta="right">{formatScore(result.preNormalisationScore)}</Table.Td>
          <Table.Td ta="right" fw={600}>
            {formatScore(result.rawScore)}
          </Table.Td>
        </>
      ) : (
        <Table.Td colSpan={2} ta="right">
          <Text inherit c="dimmed">
            No result
          </Text>
        </Table.Td>
      )}
    </Table.Tr>
  )
}
