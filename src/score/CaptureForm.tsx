// The capture form (kanban/in-progress/score-capture.md WI-5, WI-6). Built
// from the task's metrics in the class definition (law 4): a number is a
// decimal input, a flag a three-way choice. Each flight carries its own
// number, typed or suggested, never taken from its position. Save sends the
// capture composite.

import { Alert, Button, Card, Group, NativeSelect, Stack, Text, TextInput, Title } from '@mantine/core'
import { useState } from 'react'
import {
  captureKey,
  formatValue,
  maxLaunches,
  metricLabel,
  metricName,
  parseSequence,
  planSave,
  rowKey,
  type AlreadyRecorded,
  type FlightRow,
  type MetricDefinition,
  type SaveTarget,
  type TaskDefinition,
} from './capture'
import type { Draft } from './draft'
import { explainCaptureFailure } from './explainCapture'
import { useSaveFlights } from './queries'

export function CaptureForm({
  task,
  target,
  draft,
  restored,
  update,
  discard,
  knownSequences,
  onSaved,
  onCorrect,
}: {
  task: TaskDefinition
  target: SaveTarget
  draft: Draft
  restored: boolean
  update: (change: (draft: Draft) => Draft) => void
  discard: () => void
  /** Flight numbers the engine is known to hold, for suggesting the next. */
  knownSequences: number[]
  onSaved: () => void
  /** Opens the correction form for a value the engine already holds. */
  onCorrect: (already: AlreadyRecorded, typed: string) => void
}) {
  const save = useSaveFlights()
  const [problems, setProblems] = useState<string[]>([])
  const [already, setAlready] = useState<(AlreadyRecorded & { typed: string })[]>([])
  const rows = draft.rows
  const max = maxLaunches(task)
  const atMax = !target.entryId && max !== undefined && rows.length >= max

  const setRow = (key: string, change: (row: FlightRow) => FlightRow) =>
    update((d) => ({ ...d, rows: d.rows.map((row) => (row.key === key ? change(row) : row)) }))

  const addFlight = () => {
    const used = [...knownSequences, ...rows.map((row) => parseSequence(row.sequence) ?? 0)]
    const next = Math.max(0, ...used) + 1
    update((d) => ({
      ...d,
      rows: [
        ...d.rows,
        { key: rowKey(), sequence: String(next), existing: false, metrics: task.metrics.map((m) => m.name), values: {} },
      ],
    }))
  }

  const submit = () => {
    setAlready([])
    const plan = planSave(rows, task.metrics)
    if (!plan.ok) {
      setProblems(plan.problems)
      return
    }
    setProblems([])
    save.mutate(
      {
        target,
        flights: plan.flights,
        journal: draft.journal,
        record: (journal) => update((d) => ({ ...d, journal })),
      },
      {
        onSuccess: (refused) => {
          if (refused.length === 0) {
            onSaved()
            return
          }
          setAlready(
            refused.map((r) => ({
              ...r,
              typed: rows.find((row) => parseSequence(row.sequence) === r.sequence)?.values[r.metric] ?? '',
            })),
          )
          settle()
        },
        onError: () => settle(),
      },
    )
  }

  // What the engine took is no longer a draft: drop it from the rows, and fix
  // the numbers of flights now open.
  const settle = () =>
    update((d) => ({
      ...d,
      rows: d.rows.map((row) => {
        const sequence = parseSequence(row.sequence)
        if (sequence === undefined) return row
        const values = Object.fromEntries(
          Object.entries(row.values).filter(([metric]) => d.journal.captured[captureKey(sequence, metric)] === undefined),
        )
        return { ...row, values, existing: row.existing || d.journal.opened.includes(sequence) }
      }),
    }))

  return (
    <Stack gap="sm">
      <Title order={3} size="h4">
        {target.entryId ? 'Add flights or missing values' : 'Record flights'}
      </Title>

      {restored && (
        <Alert color="blue" role="group" title="Unsaved entry restored">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">What you typed earlier on this phone hasn't been saved yet.</Text>
            <Button size="xs" variant="subtle" onClick={discard}>
              Discard it
            </Button>
          </Stack>
        </Alert>
      )}

      {rows.length === 0 && (
        <Text size="sm" c="dimmed">
          Nothing is missing. Add a flight if the pilot flew another.
        </Text>
      )}

      {rows.map((row) => (
        <FlightCard
          key={row.key}
          row={row}
          metrics={task.metrics}
          removable={!row.existing && rows.length > 1}
          onChange={(change) => setRow(row.key, change)}
          onRemove={() => update((d) => ({ ...d, rows: d.rows.filter((r) => r.key !== row.key) }))}
        />
      ))}

      <Button variant="default" onClick={addFlight} disabled={atMax} style={{ alignSelf: 'flex-start' }}>
        Add a flight
      </Button>

      {problems.length > 0 && (
        <Alert color="red" role="alert">
          {problems.map((problem) => (
            <Text key={problem} size="sm">
              {problem}
            </Text>
          ))}
        </Alert>
      )}
      {save.isError && (
        <Alert color="red" role="alert" title="Not saved yet">
          {explainCaptureFailure(save.error)}
        </Alert>
      )}
      {already.length > 0 && (
        <Alert color="yellow" role="group" title="Already recorded">
          <Stack gap="xs">
            <Text size="sm">
              SoarScore already holds a value for these, so they weren't saved. The rest was. To change
              one, correct it.
            </Text>
            {already.map((a) => {
              const last = a.amendments[a.amendments.length - 1]
              return (
                <Group key={captureKey(a.sequence, a.metric)} gap="xs" justify="space-between">
                  <Text size="sm">
                    Flight {a.sequence}, {metricName(a.metric).toLowerCase()}: SoarScore has{' '}
                    <strong>{formatValue(a.value)}</strong>
                    {last && ` — ${last.reason} by ${last.by}`}
                  </Text>
                  <Button size="xs" variant="light" onClick={() => onCorrect(a, a.typed)}>
                    Correct it to {a.typed || formatValue(a.sentValue)}
                  </Button>
                </Group>
              )
            })}
          </Stack>
        </Alert>
      )}

      <Button onClick={submit} loading={save.isPending} style={{ alignSelf: 'flex-start' }}>
        Save
      </Button>
    </Stack>
  )
}

function FlightCard({
  row,
  metrics,
  removable,
  onChange,
  onRemove,
}: {
  row: FlightRow
  metrics: MetricDefinition[]
  removable: boolean
  onChange: (change: (row: FlightRow) => FlightRow) => void
  onRemove: () => void
}) {
  const shown = metrics.filter((metric) => row.metrics.includes(metric.name))
  return (
    <Card withBorder padding="sm" role="group" aria-label={`Flight ${row.sequence || 'without a number'}`}>
      <Stack gap="xs">
        <Group justify="space-between" align="flex-end" wrap="nowrap">
          {row.existing ? (
            <Text fw={600}>Flight {row.sequence}</Text>
          ) : (
            <TextInput
              label="Flight number"
              inputMode="numeric"
              w={120}
              value={row.sequence}
              onChange={(event) => {
                const sequence = event.currentTarget.value
                onChange((r) => ({ ...r, sequence }))
              }}
            />
          )}
          {removable && (
            <Button size="xs" variant="subtle" color="gray" onClick={onRemove}>
              Remove
            </Button>
          )}
        </Group>
        {row.existing && shown.length < metrics.length && (
          <Text size="xs" c="dimmed">
            Only what is still missing is shown.
          </Text>
        )}
        {shown.map((metric) => (
          <MetricInput
            key={metric.name}
            metric={metric}
            value={row.values[metric.name] ?? ''}
            onChange={(value) => onChange((r) => ({ ...r, values: { ...r.values, [metric.name]: value } }))}
          />
        ))}
      </Stack>
    </Card>
  )
}

export function MetricInput({
  metric,
  value,
  onChange,
  label = metricLabel(metric),
  required = false,
}: {
  metric: MetricDefinition
  value: string
  onChange: (value: string) => void
  label?: string
  required?: boolean
}) {
  const assumed = metric.whenNotRecorded ? formatValue(metric.whenNotRecorded) : undefined
  const description = metric.declaredBeforeLaunch ? 'Declared before launch' : undefined
  if (metric.kind === 'Flag') {
    return (
      <NativeSelect
        label={label}
        description={description}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        data={[
          {
            value: '',
            label: required ? 'Choose' : assumed ? `Not recorded (counts as ${assumed})` : 'Not recorded',
          },
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ]}
      />
    )
  }
  return (
    <TextInput
      label={label}
      description={description}
      inputMode="decimal"
      autoComplete="off"
      placeholder={!required && assumed !== undefined ? `Blank counts as ${assumed}` : undefined}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  )
}
