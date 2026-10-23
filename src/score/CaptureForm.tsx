// The capture form (score-capture.md WI-5, WI-6). Built
// from the task's metrics in the class definition (law 4): a number is a
// decimal input, a flight time minutes plus seconds, a flag a three-way
// choice (not recorded, yes or no: engineering-rigour.md WI-1). Each flight
// carries its own number, typed or suggested, never taken from its position.
// Save sends the capture composite. It is a real form, so the phone
// keyboard's Go key saves too; a field that is never complete on its own (a
// flight number, the minutes of a time) moves on to the next field instead.

import {
  Alert,
  Button,
  Card,
  Group,
  NativeSelect,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { useId, useRef, useState } from 'react'
import { captureKey, type AlreadyRecorded, type SaveTarget } from './capture'
import {
  instrumentFor,
  isFlightTime,
  isSingleFlight,
  joinDuration,
  maxLaunches,
  parseSequence,
  planSave,
  readingOptions,
  rowKey,
  splitDuration,
  type DeclaredInstrument,
  type FlightRow,
} from './typed'
import { formatValue, metricLabelFor, metricName, type MetricDefinition } from '../common/metricDisplay'
import type { TaskDefinition } from '../common/taskRounds'
import type { Draft } from './draft'
import { explainCaptureFailure } from './explainCapture'
import { useSaveFlights } from './queries'
import { nextOnEnter } from './formKeys'

export function CaptureForm({
  task,
  target,
  draft,
  restored,
  update,
  discard,
  knownSequences,
  instruments = [],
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
  /** The competition's declared tapes, for offering their readings. */
  instruments?: readonly DeclaredInstrument[]
  onSaved: () => void
  /** Opens the correction form for a value the engine already holds. */
  onCorrect: (already: AlreadyRecorded, typed: string) => void
}) {
  const save = useSaveFlights()
  // Set from the moment a save starts until it settles, so a second Enter
  // (or tap) can't start the composite again before the button shows busy.
  const saving = useRef(false)
  const [problems, setProblems] = useState<string[]>([])
  const [already, setAlready] = useState<(AlreadyRecorded & { typed: string })[]>([])
  const rows = draft.rows
  const max = maxLaunches(task)
  const single = isSingleFlight(task)
  const atMax = !target.entryId && max !== undefined && rows.length >= max

  const setRow = (key: string, change: (row: FlightRow) => FlightRow) =>
    update((d) => ({ ...d, rows: d.rows.map((row) => (row.key === key ? change(row) : row)) }))

  const addFlight = () => {
    if (single) return
    const used = [...knownSequences, ...rows.map((row) => parseSequence(row.sequence) ?? 0)]
    const next = Math.max(0, ...used) + 1
    update((d) => ({
      ...d,
      rows: [
        ...d.rows,
        {
          key: rowKey(),
          sequence: String(next),
          existing: false,
          metrics: task.metrics.map((m) => m.name),
          values: {},
        },
      ],
    }))
  }

  const submit = () => {
    if (saving.current) return
    setAlready([])
    // A single-flight task never asks for the number, so old drafts may
    // carry an empty one: it is always flight 1.
    const planned = single ? rows.map((row) => ({ ...row, sequence: '1' })) : rows
    const plan = planSave(planned, task.metrics, [...instruments])
    if (!plan.ok) {
      setProblems(plan.problems)
      return
    }
    setProblems([])
    saving.current = true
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
              typed: planned.find((row) => parseSequence(row.sequence) === r.sequence)?.values[r.metric] ?? '',
            })),
          )
          settle()
        },
        onError: () => settle(),
        onSettled: () => {
          saving.current = false
        },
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
          Object.entries(row.values).filter(
            ([metric]) => d.journal.captured[captureKey(sequence, metric)] === undefined,
          ),
        )
        return { ...row, values, existing: row.existing || d.journal.opened.includes(sequence) }
      }),
    }))

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <Stack gap="sm">
        <Title order={3} size="h4">
          {target.entryId
            ? single
              ? 'Add missing values'
              : 'Add flights or missing values'
            : single
              ? 'Record flight'
              : 'Record flights'}
        </Title>

        {restored && (
          <Alert color="blue" role="group" title="Unsaved entry restored">
            <Stack gap="xs" align="flex-start">
              <Text size="sm">What you typed earlier on this phone hasn't been saved yet.</Text>
              <Button size="xs" variant="light" onClick={discard}>
                Discard it
              </Button>
            </Stack>
          </Alert>
        )}

        {rows.length === 0 && (
          <Text size="sm" c="dimmed">
            {single ? 'Nothing is missing.' : 'Nothing is missing. Add a flight if the pilot flew another.'}
          </Text>
        )}

        {rows.map((row) => (
          <FlightCard
            key={row.key}
            row={row}
            metrics={task.metrics}
            instruments={instruments}
            fixedSequence={single}
            removable={!single && !row.existing && rows.length > 1}
            onChange={(change) => setRow(row.key, change)}
            onRemove={() => update((d) => ({ ...d, rows: d.rows.filter((r) => r.key !== row.key) }))}
          />
        ))}

        {!single && (
          <Button variant="default" onClick={addFlight} disabled={atMax} style={{ alignSelf: 'flex-start' }}>
            Add a flight
          </Button>
        )}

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
          <Alert color="yellow" role="status" title="Already recorded">
            <Stack gap="xs">
              <Text size="sm">
                SoarScore already holds a value for these, so they weren't saved. The rest was. To change one, correct
                it.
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

        <Button type="submit" loading={save.isPending} style={{ alignSelf: 'flex-start' }}>
          Save
        </Button>
      </Stack>
    </form>
  )
}

function FlightCard({
  row,
  metrics,
  instruments,
  fixedSequence,
  removable,
  onChange,
  onRemove,
}: {
  row: FlightRow
  metrics: MetricDefinition[]
  instruments: readonly DeclaredInstrument[]
  fixedSequence: boolean
  removable: boolean
  onChange: (change: (row: FlightRow) => FlightRow) => void
  onRemove: () => void
}) {
  const shown = metrics.filter((metric) => row.metrics.includes(metric.name))
  // A single-flight task never asks for the number: it is always flight 1,
  // so the card carries no heading at all.
  const sequence = fixedSequence ? '1' : row.sequence
  return (
    <Card withBorder padding="sm" role="group" aria-label={`Flight ${sequence || 'without a number'}`}>
      <Stack gap="xs">
        {!fixedSequence && (
          <Group justify="space-between" align="flex-end" wrap="nowrap">
            {row.existing ? (
              <Text fw={600}>Flight {sequence}</Text>
            ) : (
              <TextInput
                label="Flight number"
                inputMode="numeric"
                enterKeyHint="next"
                onKeyDown={nextOnEnter}
                autoComplete="off"
                w={120}
                value={row.sequence}
                onChange={(event) => {
                  const sequence = event.currentTarget.value
                  onChange((r) => ({ ...r, sequence }))
                }}
              />
            )}
            {removable && (
              <Button size="xs" variant="light" color="gray" onClick={onRemove}>
                Remove
              </Button>
            )}
          </Group>
        )}
        {row.existing && shown.length < metrics.length && (
          <Text size="xs" c="dimmed">
            Only what is still missing is shown.
          </Text>
        )}
        {shown.map((metric) => (
          <MetricInput
            key={metric.name}
            metric={metric}
            instrument={instrumentFor(instruments, metric.name)}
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
  instrument,
  value,
  onChange,
  label,
  required = false,
}: {
  metric: MetricDefinition
  instrument?: DeclaredInstrument | null
  value: string
  onChange: (value: string) => void
  label?: string
  required?: boolean
}) {
  const text = label ?? metricLabelFor(metric, instrument)
  const assumed = metric.whenNotRecorded ? formatValue(metric.whenNotRecorded) : undefined
  const description = metric.declaredBeforeLaunch ? 'Declared before launch' : undefined
  if (metric.kind === 'Flag') {
    return (
      <FlagInput
        label={text}
        hints={[description, required ? 'Choose yes or no' : assumed ? `Not recorded counts as ${assumed}` : undefined]}
        required={required}
        value={value}
        onChange={onChange}
      />
    )
  }
  // A declared tape reads marks, not free distances: offer its readings.
  if (instrument) {
    const options = readingOptions(instrument.scale).map(String)
    if (value !== '' && !options.includes(value)) options.push(value)
    return (
      <NativeSelect
        label={text}
        description={instrument.instrument}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        data={[
          {
            value: '',
            label: required ? 'Choose' : assumed ? `Not recorded (counts as ${assumed})` : 'Not recorded',
          },
          ...options.map((reading) => ({ value: reading, label: reading })),
        ]}
      />
    )
  }
  // Flight times are minutes plus seconds: the boxes join as "M:SS.s" and
  // the save multiplies up to total seconds. Both inputs carry the same
  // description so their boxes sit on one line; the seconds hint lives in
  // the seconds column, underneath its box.
  if (isFlightTime(metric)) {
    const base = label ?? metricName(metric.name)
    const parts = splitDuration(value)
    return (
      <Group gap="xs" align="flex-start" wrap="nowrap">
        <TextInput
          label={`${base} (min)`}
          description={description}
          inputMode="numeric"
          enterKeyHint="next"
          onKeyDown={nextOnEnter}
          autoComplete="off"
          w={110}
          value={parts.minutes}
          onChange={(event) => onChange(joinDuration(event.currentTarget.value, parts.seconds))}
        />
        <Stack gap={2}>
          <TextInput
            label={`${base} (sec)`}
            description={description}
            inputMode="decimal"
            enterKeyHint="go"
            autoComplete="off"
            placeholder={!required && assumed !== undefined ? `Blank counts as ${assumed}` : undefined}
            w={150}
            value={parts.seconds}
            onChange={(event) => onChange(joinDuration(parts.minutes, event.currentTarget.value))}
          />
          <Text size="xs" c="dimmed">
            Seconds and decimals, under 60
          </Text>
        </Stack>
      </Group>
    )
  }
  return (
    <TextInput
      label={text}
      description={description}
      inputMode="decimal"
      enterKeyHint="go"
      autoComplete="off"
      placeholder={!required && assumed !== undefined ? `Blank counts as ${assumed}` : undefined}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  )
}

/**
 * A flag as three choices side by side: not recorded, yes, no. Officials
 * record exceptions, so it starts at not recorded (never an implicit "no"),
 * and the class's assumed value applies until a choice is made. A required
 * correction offers only yes and no. The group is named by the metric's
 * label, from the class definition (law 4).
 */
function FlagInput({
  label,
  hints,
  required,
  value,
  onChange,
}: {
  label: string
  hints: (string | undefined)[]
  required: boolean
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const hint = hints.filter(Boolean).join(' · ')
  const choices = [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ]
  return (
    <Stack gap={4}>
      <Text id={`${id}-label`} size="sm" fw={500} component="div">
        {label}
      </Text>
      {hint && (
        <Text id={`${id}-hint`} size="xs" c="dimmed" component="div">
          {hint}
        </Text>
      )}
      <SegmentedControl
        fullWidth
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        value={value}
        onChange={onChange}
        data={required ? choices : [{ value: '', label: 'Not recorded' }, ...choices]}
      />
    </Stack>
  )
}
