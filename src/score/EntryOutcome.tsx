// The engine's result for an entry and the values SoarScore holds for it, in
// one card: per flight, one row per recorded value, with the points the engine
// gave it before normalising (Raw) and after (Normalised), and a way to
// correct it (score-capture.md WI-8; recorded-values-on-capture.md; the
// owner's 2026-11-12 merge of the two boxes; entry-card-normalised-points.md;
// entry-card-results-table.md). Every figure is the engine's, shown as it
// arrives (law 3): nothing here adds, scales or compares scores.

import { Alert, Badge, Card, Group, Stack, Table, Text } from '@mantine/core'
import type { Schema } from '../api/client'
import {
  formatMeasurement,
  metricLabelForValue,
  metricName,
  type MeasuredValue,
  type MetricDefinition,
} from '../common/metricDisplay'
import { normalisedTermMetric, termMetric } from '../common/resultMetrics'
import type { TaskDefinition, TaskRoundRef } from '../common/taskRounds'
import { formatScore } from '../shell/formatScore'
import { explainScoreReadFailure } from './explainCapture'
import { isSingleFlight } from './typed'
import { useGroupResult } from './queries'

type EntryView = Schema<'EntryView'>
type Measurement = Schema<'EntryMeasurementView'>
type Term = Schema<'ScoreTermView'>

/** The engine's points for one value, before normalising and after. */
type Points = { raw: number[]; normalised: number[] }

/** One line of the table: a recorded value, or an engine term with no recorded value. */
type Row =
  | {
      kind: 'value'
      key: string
      definition: MetricDefinition | undefined
      label: string
      instrument: string | null
      measurement: Measurement
      points: Points
    }
  | { kind: 'term'; key: string; label: string; points: Points }

/**
 * One data row's height: a two-line metric label plus its tape line at the
 * phone width, so a row with a tape and one without leave every row the same
 * height (owner, 2026-11-13). More lines grow their row.
 */
const ROW_HEIGHT = 68

export function EntryOutcome({
  at,
  groupId,
  competitorId,
  entryView,
  task,
  instruments,
}: {
  at: TaskRoundRef
  groupId: string
  competitorId: string
  entryView: EntryView | undefined
  task: TaskDefinition
  instruments: readonly Schema<'DeclaredInstrument'>[]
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
    <Card withBorder padding="sm" role="region" aria-label={chosen ? 'Results' : 'Recorded'}>
      <Stack gap="xs">
        <Group justify="space-between" wrap="nowrap">
          <Text fw={600}>
            {chosen ? 'Results' : 'Recorded'}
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
          const notes = notesFor(rows)
          return (
            <Card key={sequence} withBorder padding="xs" role="group" aria-label={`Recorded flight ${sequence}`}>
              <Stack gap="xs">
                {!single && <Text fw={600}>Flight {sequence}</Text>}
                {rows.length === 0 ? (
                  <Text size="sm" c="dimmed">
                    No values recorded yet.
                  </Text>
                ) : (
                  <Table
                    fz="sm"
                    verticalSpacing={4}
                    horizontalSpacing={6}
                    aria-label={`Flight ${sequence} values and points`}
                  >
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Metric</Table.Th>
                        <Table.Th>Recorded</Table.Th>
                        <Table.Th ta="right">Raw</Table.Th>
                        <Table.Th ta="right">Normalised</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {rows.map((row) => (
                        // Every row the same height, whatever its label wraps to.
                        <Table.Tr key={row.key} h={ROW_HEIGHT}>
                          <Table.Th scope="row" fw={400}>
                            <Text size="sm">{row.label}</Text>
                            {row.kind === 'value' && row.instrument && (
                              <Text size="xs" c="dimmed">
                                {row.instrument}
                              </Text>
                            )}
                          </Table.Th>
                          <Table.Td>
                            <Text size="sm">
                              {row.kind === 'value' ? formatMeasurement(row.definition, row.measurement.value) : ''}
                            </Text>
                          </Table.Td>
                          <Table.Td ta="right">
                            <Text size="sm" c={row.points.raw.length === 0 ? 'dimmed' : undefined}>
                              {pointsText(row.points.raw)}
                            </Text>
                          </Table.Td>
                          <Table.Td ta="right">
                            <Text size="sm" c={row.points.normalised.length === 0 ? 'dimmed' : undefined}>
                              {pointsText(row.points.normalised)}
                            </Text>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                )}
                {notes.map((note) => (
                  <Text key={note.key} size="xs" c="dimmed">
                    {note.text}
                  </Text>
                ))}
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
 * recorded value. A value's points are the engine's pre-normalisation terms and
 * its post-normalisation terms, each joined by the metric it read.
 */
function rowsFor(
  measurements: readonly Measurement[],
  terms: readonly Term[],
  normalisedTerms: readonly Term[],
  task: TaskDefinition,
  instruments: readonly Schema<'DeclaredInstrument'>[],
): Row[] {
  const pointsFor = (metric: string): Points => ({
    raw: terms.filter((t) => termMetric(task, t) === metric).map((t) => t.points),
    normalised: normalisedTerms.filter((t) => normalisedTermMetric(task, t) === metric).map((t) => t.points),
  })
  const pointsOf = (term: Term, normalised: boolean): Points =>
    normalised ? { raw: [], normalised: [term.points] } : { raw: [term.points], normalised: [] }
  const values = measurements.map((measurement): Row => {
    const metric = task.metrics.find((m) => m.name === measurement.metric)
    const declared = instruments.find((d) => d.metric === measurement.metric)
    const shown = measurement.instrument ? instruments.find((d) => d.instrument === measurement.instrument) : declared
    return {
      kind: 'value',
      key: `value-${measurement.metric}`,
      definition: metric,
      label: metric ? metricLabelForValue(metric, shown) : measurement.metric,
      instrument: measurement.instrument,
      measurement,
      points: pointsFor(measurement.metric),
    }
  })
  const metricOf = (t: Term, normalised: boolean) => (normalised ? normalisedTermMetric(task, t) : termMetric(task, t))
  const used = new Set(measurements.map((m) => m.metric))
  const extras = (list: readonly Term[], normalised: boolean, keyPrefix: string): Row[] =>
    list
      .filter((t) => {
        const ref = metricOf(t, normalised)
        return ref === null || !used.has(ref)
      })
      .map((t): Row => {
        const ref = metricOf(t, normalised)
        return {
          kind: 'term',
          key: `${keyPrefix}${t.termIndex}`,
          // eslint-disable-next-line no-restricted-syntax -- law 3: numbers the term's label from 1; not score arithmetic
          label: ref ? metricName(ref) : `Term ${t.termIndex + 1}`,
          points: pointsOf(t, normalised),
        }
      })
  return [...values, ...extras(terms, false, 'term-'), ...extras(normalisedTerms, true, 'normalised-term-')]
}

/** A value's points as the engine sent them, or a dash where it awarded none on that side. */
function pointsText(points: readonly number[]): string {
  return points.length === 0 ? '—' : points.map((p) => formatScore(p)).join(' · ')
}

/**
 * The correction detail below the table, so a row holds its label and the tape
 * it was read on: a correction and its reason.
 */
function notesFor(rows: readonly Row[]): { key: string; text: string }[] {
  return rows.flatMap((row) => {
    if (row.kind !== 'value') return []
    return row.measurement.amendments.map((amendment, index) => ({
      key: `${row.key}-amendment-${index}`,
      text: `${row.label}: was ${formatMeasurement(
        row.definition,
        originalBefore(row.measurement, index),
      )} — ${amendment.reason} by ${amendment.by}.`,
    }))
  })
}

/** What a measurement held before amendment `index`: the original, then each prior correction. */
function originalBefore(measurement: Measurement, index: number): MeasuredValue {
  let value = measurement.original
  for (const amendment of measurement.amendments.slice(0, index)) {
    value = amendment.newValue
  }
  return value
}
