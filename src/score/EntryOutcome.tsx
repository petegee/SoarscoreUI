// The engine's result for an entry and the values SoarScore holds for it, in
// one card: per flight, one row per recorded value, with the points the engine
// gave it — before normalising, and after — and a way to correct it
// (score-capture.md WI-8; recorded-values-on-capture.md; the owner's 2026-11-12
// merge of the two boxes; entry-card-normalised-points.md). Every figure is the
// engine's, shown as it arrives (law 3): nothing here adds, scales or compares
// scores.

import { Alert, Badge, Button, Card, Group, Stack, Table, Text } from '@mantine/core'
import type { Schema } from '../api/client'
import { formatValue, metricLabelFor, metricName, type MeasuredValue } from '../common/metricDisplay'
import type { TaskDefinition, TaskRoundRef } from '../common/taskRounds'
import { formatScore } from '../shell/formatScore'
import { explainScoreReadFailure } from './explainCapture'
import { isSingleFlight } from './typed'
import { useGroupResult } from './queries'

type EntryView = Schema<'EntryView'>
type Measurement = Schema<'EntryMeasurementView'>
type Term = Schema<'ScoreTermView'>

/** One points figure the engine awarded, and whether it was added after normalising. */
type Award = { points: number; afterNormalising: boolean }

/** One line of the merged table: a recorded value, or an engine term with no recorded value. */
type Row =
  | {
      kind: 'value'
      key: string
      metric: string
      label: string
      instrument: string | null
      measurement: Measurement
      awards: Award[]
    }
  | { kind: 'term'; key: string; label: string; awards: Award[] }

export function EntryOutcome({
  at,
  groupId,
  competitorId,
  entryView,
  task,
  instruments,
  onCorrect,
}: {
  at: TaskRoundRef
  groupId: string
  competitorId: string
  entryView: EntryView | undefined
  task: TaskDefinition
  instruments: readonly Schema<'DeclaredInstrument'>[]
  /** Opens the correction form for a recorded value; absent, the card is read-only. */
  onCorrect?: (sequence: number, metric: string, current: MeasuredValue) => void
}) {
  const result = useGroupResult(at, groupId, entryView !== undefined)
  if (!entryView) return null

  const mine = (result.data ?? [])
    .flatMap((group) => group.results)
    .filter((r) => r.competitorRef.value === competitorId)
  // The entry this card is about: match the result's role (an Original with a
  // reflight's, a filler's with a filler's).
  const chosen = mine.find((r) => r.role === entryView.role)
  // The entry's flights in order, then any the engine scores that it doesn't hold.
  const sequences = [
    ...entryView.flights.map((f) => f.sequence),
    ...(chosen?.flights.map((f) => f.sequence) ?? []).filter(
      (sequence) => !entryView.flights.some((flight) => flight.sequence === sequence),
    ),
  ]
  const single = isSingleFlight(task)

  return (
    <Card withBorder padding="sm" role="region" aria-label={chosen ? "SoarScore's result" : 'Recorded'}>
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap">
          <Text fw={600}>
            {chosen ? "SoarScore's result" : 'Recorded'}
            {chosen && chosen.role !== 'Original' && ` (${chosen.role.toLowerCase()} entry)`}
          </Text>
          {chosen && (
            <Badge color={chosen.state === 'Valid' ? 'green' : 'gray'} variant="light">
              {chosen.state === 'Valid' ? 'Scored' : 'No result'}
            </Badge>
          )}
        </Group>

        {result.isError && (
          <Alert color="yellow" role="group" title="No result to show">
            {explainScoreReadFailure(result.error)}
          </Alert>
        )}
        {chosen?.state === 'Valid' && (
          <Text size="sm">
            Score <strong>{formatScore(chosen.rawScore)}</strong> · before normalising in the group{' '}
            <strong>{formatScore(chosen.preNormalisationScore)}</strong>
          </Text>
        )}
        {chosen?.awaitingCapture.map((pending) => (
          <Text key={`${pending.flightSequence}-${pending.awaitedMetric}`} size="sm" c="orange">
            Waiting for {metricName(pending.awaitedMetric).toLowerCase()} on flight {pending.flightSequence}.
          </Text>
        ))}
        {chosen?.warnings.map((warning) => (
          <Text key={warning.code} size="sm" c="orange">
            {warning.message}
          </Text>
        ))}

        {sequences.map((sequence) => {
          const flight = chosen?.flights.find((f) => f.sequence === sequence)
          const measurements = entryView.flights.find((f) => f.sequence === sequence)?.measurements ?? []
          const rows = rowsFor(measurements, flight?.terms ?? [], flight?.normalisedTerms ?? [], task, instruments)
          return (
            <Card key={sequence} withBorder padding="xs" role="group" aria-label={`Recorded flight ${sequence}`}>
              <Stack gap="xs">
                {!single && <Text fw={600}>Flight {sequence}</Text>}
                {rows.length === 0 ? (
                  <Text size="sm" c="dimmed">
                    No values recorded yet.
                  </Text>
                ) : (
                  <Table fz="sm" verticalSpacing={4} aria-label={`Flight ${sequence} values and points`}>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Metric</Table.Th>
                        <Table.Th>Recorded</Table.Th>
                        <Table.Th ta="right">Points</Table.Th>
                        <Table.Th aria-label="Correct" />
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {rows.map((row) => (
                        <Table.Tr key={row.key}>
                          <Table.Td>
                            <Text size="sm">{row.label}</Text>
                            {row.kind === 'value' && row.instrument && (
                              <Text size="xs" c="dimmed">
                                On {row.instrument}
                              </Text>
                            )}
                            {row.kind === 'value' &&
                              row.measurement.amendments.map((amendment, index) => (
                                <Text key={index} size="xs" c="dimmed">
                                  Was {formatValue(originalBefore(row.measurement, index))} — {amendment.reason} by{' '}
                                  {amendment.by}.
                                </Text>
                              ))}
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm">{row.kind === 'value' ? formatValue(row.measurement.value) : ''}</Text>
                          </Table.Td>
                          <Table.Td ta="right">
                            <Text size="sm">{awardsText(row.awards)}</Text>
                          </Table.Td>
                          <Table.Td>
                            {onCorrect && row.kind === 'value' && (
                              <Button
                                size="xs"
                                variant="light"
                                onClick={() => onCorrect(sequence, row.metric, row.measurement.value)}
                              >
                                Correct
                              </Button>
                            )}
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                )}
              </Stack>
            </Card>
          )
        })}

        {chosen && (
          <Text size="xs" c="dimmed">
            Provisional: it changes as the rest of the group is recorded. The flights shown are the ones the task
            scores.
          </Text>
        )}
      </Stack>
    </Card>
  )
}

/**
 * The rows for one flight: a recorded value each, then any engine term with no
 * recorded value. A value's awards are the engine's pre-normalisation terms
 * then its post-normalisation ones, each joined by the metric it read.
 */
function rowsFor(
  measurements: readonly Measurement[],
  terms: readonly Term[],
  normalisedTerms: readonly Term[],
  task: TaskDefinition,
  instruments: readonly Schema<'DeclaredInstrument'>[],
): Row[] {
  const awardsFor = (metric: string): Award[] => [
    ...terms.filter((t) => t.metricRef === metric).map((t): Award => ({ points: t.points, afterNormalising: false })),
    ...normalisedTerms
      .filter((t) => t.metricRef === metric)
      .map((t): Award => ({ points: t.points, afterNormalising: true })),
  ]
  const values = measurements.map((measurement): Row => {
    const metric = task.metrics.find((m) => m.name === measurement.metric)
    const declared = instruments.find((d) => d.metric === measurement.metric)
    const shown = measurement.instrument ? instruments.find((d) => d.instrument === measurement.instrument) : declared
    return {
      kind: 'value',
      key: `value-${measurement.metric}`,
      metric: measurement.metric,
      label: metric ? metricLabelFor(metric, shown) : measurement.metric,
      instrument: measurement.instrument,
      measurement,
      awards: awardsFor(measurement.metric),
    }
  })
  const used = new Set(measurements.map((m) => m.metric))
  const extras = (list: readonly Term[], afterNormalising: boolean, keyPrefix: string): Row[] =>
    list
      .filter((t) => t.metricRef === null || !used.has(t.metricRef))
      .map((t): Row => ({
        kind: 'term',
        key: `${keyPrefix}${t.termIndex}`,
        // eslint-disable-next-line no-restricted-syntax -- law 3: numbers the term's label from 1; not score arithmetic
        label: t.metricRef ? metricName(t.metricRef) : `Term ${t.termIndex + 1}`,
        awards: [{ points: t.points, afterNormalising }],
      }))
  return [...values, ...extras(terms, false, 'term-'), ...extras(normalisedTerms, true, 'normalised-term-')]
}

/** A value's points as the engine sent them, each marked when it was added after normalising. */
function awardsText(awards: readonly Award[]): string {
  return awards
    .map((award) => `${formatScore(award.points)}${award.afterNormalising ? ' after normalising' : ''}`)
    .join(' · ')
}

/** What a measurement held before amendment `index`: the original, then each prior correction. */
function originalBefore(measurement: Measurement, index: number): MeasuredValue {
  let value = measurement.original
  for (const amendment of measurement.amendments.slice(0, index)) {
    value = amendment.newValue
  }
  return value
}
