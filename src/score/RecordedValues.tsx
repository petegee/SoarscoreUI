// What SoarScore holds for one entry, value by value
// (recorded-values-on-capture.md). Every figure is the
// engine's, shown as it arrives (law 3): nothing here adds or compares.

import { Button, Card, Group, Stack, Text, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { formatValue, metricLabelFor, type MeasuredValue } from '../common/metricDisplay'
import { isSingleFlight, type DeclaredInstrument } from './typed'
import type { TaskDefinition } from '../common/taskRounds'

type EntryView = Schema<'EntryView'>

export function RecordedValues({
  entry,
  task,
  instruments = [],
  onCorrect,
}: {
  entry: EntryView
  task: TaskDefinition
  /** The competition's declared tapes, so labels use the tape's unit. */
  instruments?: readonly DeclaredInstrument[]
  /** Opens the correction form for a recorded value, showing its current value. */
  onCorrect: (sequence: number, metric: string, current: MeasuredValue) => void
}) {
  if (entry.flights.length === 0) return null
  // A single-flight task is always flight 1, so its card carries no heading.
  const single = isSingleFlight(task)
  const label = (name: string) => {
    const metric = task.metrics.find((m) => m.name === name)
    if (!metric) return name
    const stored = entry.flights.flatMap((f) => f.measurements).find((m) => m.metric === name)
    const declared = (instruments ?? []).find((d) => d.metric === name)
    // The stored instrument names the tape actually read; otherwise the
    // declared one sets the unit a new reading would use.
    const shown = stored?.instrument ? (instruments ?? []).find((d) => d.instrument === stored.instrument) : declared
    return metricLabelFor(metric, shown)
  }
  return (
    <Stack gap="sm">
      <Title order={3} size="h4">
        Recorded
      </Title>
      {entry.flights.map((flight) => (
        <Card
          key={flight.sequence}
          withBorder
          padding="sm"
          role="group"
          aria-label={`Recorded flight ${flight.sequence}`}
        >
          <Stack gap="xs">
            {!single && <Text fw={600}>Flight {flight.sequence}</Text>}
            {flight.measurements.length === 0 && (
              <Text size="sm" c="dimmed">
                No values recorded yet.
              </Text>
            )}
            {flight.measurements.map((m) => (
              <Stack key={m.metric} gap={2}>
                <Group gap="xs" justify="space-between" wrap="nowrap">
                  <Text size="sm">
                    {label(m.metric)} <strong>{formatValue(m.value)}</strong>
                  </Text>
                  <Button size="xs" variant="light" onClick={() => onCorrect(flight.sequence, m.metric, m.value)}>
                    Correct
                  </Button>
                </Group>
                {m.instrument && (
                  <Text size="xs" c="dimmed">
                    On {m.instrument}
                  </Text>
                )}
                {m.amendments.length > 0 && (
                  <Stack gap={2}>
                    {m.amendments.map((a, i) => (
                      <Text key={i} size="xs" c="dimmed">
                        Was {formatValue(metricOriginal(m, i))} — {a.reason} by {a.by}.
                      </Text>
                    ))}
                  </Stack>
                )}
              </Stack>
            ))}
          </Stack>
        </Card>
      ))}
    </Stack>
  )
}

/** What the measurement held before amendment `index`: the original, then each prior correction. */
function metricOriginal(
  m: { original: MeasuredValue; amendments: Schema<'Amendment'>[] },
  index: number,
): MeasuredValue {
  return index === 0 ? m.original : m.amendments[index - 1].newValue
}
