// The capture form (score-capture.md WI-5, WI-6). Built
// from the task's metrics in the class definition (law 4): a number is a
// decimal input, a flight time minutes plus seconds, a flag a three-way
// choice (not recorded, yes or no: engineering-rigour.md WI-1). Each flight
// carries its own number, typed or suggested, never taken from its position.
// Save sends the capture composite. It is a real form, so the phone
// keyboard's Go key saves too; a field that is never complete on its own (a
// flight number, the minutes of a time) moves on to the next field instead.

import {
  Accordion,
  Alert,
  Button,
  Card,
  Group,
  Input,
  NativeSelect,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { useId, useRef, useState, type FocusEvent, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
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
  type Problem,
} from './typed'
import { formatValue, metricLabelFor, metricName, type MetricDefinition } from '../common/metricDisplay'
import type { TaskDefinition } from '../common/taskRounds'
import type { Draft } from './draft'
import { explainCaptureFailure } from './explainCapture'
import { useSaveFlights } from './queries'
import { focusFirstInvalid, nextOnEnter } from './formFocus'
import { SectionTitle } from '../shell/headings'

export function CaptureForm({
  task,
  target,
  draft,
  fresh = false,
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
  /** An entry with no flights yet is filled in like a first entry (reflight-entry-capture.md WI-2). */
  fresh?: boolean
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
  // What can't be sent yet: each shown against its own field, and the ones
  // tied to no field in the summary (engineering-rigour.md WI-1).
  const [problems, setProblems] = useState<Problem[]>([])
  const form = useRef<HTMLFormElement>(null)
  const [already, setAlready] = useState<(AlreadyRecorded & { typed: string })[]>([])
  const rows = draft.rows
  const max = maxLaunches(task)
  const single = isSingleFlight(task)
  const recorded = target.entryId !== undefined && !fresh
  const atMax = !recorded && max !== undefined && rows.length >= max

  const setRow = (key: string, change: (row: FlightRow) => FlightRow) =>
    update((d) => ({ ...d, rows: d.rows.map((row) => (row.key === key ? change(row) : row)) }))
  // A field's problem goes once it is edited; the rest stay until the next save.
  const settleProblem = (row: string, metric?: string) =>
    setProblems((list) => list.filter((p) => !(p.row === row && p.metric === metric)))
  const unplaced = [...new Set(problems.filter((p) => p.row === undefined).map((p) => p.message))]
  const placed = problems.filter((p) => p.row !== undefined).length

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
      // Rendered first, so the fields are marked before focus goes to the first.
      flushSync(() => setProblems(plan.problems))
      focusFirstInvalid(form.current)
      // With no field to go to, the summary is all there is to see. Otherwise
      // bring the field's message up too: a field that already had focus
      // (Enter in it saved) takes it again without scrolling.
      if (plan.problems.every((p) => p.row === undefined)) reveal(form.current?.querySelector('.not-sent'))
      else reveal(document.activeElement && fieldOf(document.activeElement))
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

  // A recorded entry's form adds what is still missing, so it stays closed
  // until the scorer asks for it (owner, 2026-11-13). A new entry's form is
  // the job itself and is always open.
  const heading = recorded
    ? single
      ? 'Additional Metrics'
      : 'Additional flights or metrics'
    : single
      ? 'Record flight'
      : 'Record flights'

  const restoredAlert = restored && (
    <Alert color="blue" role="group" title="Unsaved entry restored">
      <Stack gap="xs" align="flex-start">
        <Text size="sm">What you typed earlier on this phone hasn't been saved yet.</Text>
        <Button size="xs" variant="light" onClick={discard}>
          Discard it
        </Button>
      </Stack>
    </Alert>
  )

  const fields = (
    <Stack gap="sm">
      {rows.length === 0 && (
        <Text size="sm" c="dimmed">
          {single ? 'Nothing is missing.' : 'Nothing is missing. Add a flight if the pilot flew another.'}
        </Text>
      )}

      {rows.map((row) => (
        <FlightCard
          key={row.key}
          row={row}
          problems={problems.filter((p) => p.row === row.key)}
          onEdited={(metric) => settleProblem(row.key, metric)}
          metrics={task.metrics}
          instruments={instruments}
          fixedSequence={single}
          removable={!single && !row.existing && rows.length > 1}
          onChange={(change) => setRow(row.key, change)}
          onRemove={() => {
            // A removed flight takes its problems with it.
            setProblems((list) => list.filter((p) => p.row !== row.key))
            update((d) => ({ ...d, rows: d.rows.filter((r) => r.key !== row.key) }))
          }}
        />
      ))}

      {!single && (
        <Button variant="default" onClick={addFlight} disabled={atMax} style={{ alignSelf: 'flex-start' }}>
          Add a flight
        </Button>
      )}

      {(unplaced.length > 0 || placed > 0) && (
        <Alert className="not-sent clear-of-save" color="red" role="alert" title="Not sent">
          {placed > 0 && (
            <Text size="sm">
              {placed === 1
                ? 'One field needs fixing first. It is marked above.'
                : `${placed} fields need fixing first. They are marked above.`}
            </Text>
          )}
          {unplaced.map((problem) => (
            <Text key={problem} size="sm">
              {problem}
            </Text>
          ))}
        </Alert>
      )}
      {save.isError && (
        <Alert ref={reveal} className="clear-of-save" color="red" role="alert" title="Not saved yet">
          {explainCaptureFailure(save.error)}
        </Alert>
      )}
      {already.length > 0 && (
        <Alert ref={reveal} className="clear-of-save" color="yellow" role="status" title="Already recorded">
          <Stack gap="xs">
            <Text size="sm">
              SoarScore already holds a value for these, so they weren't saved. The rest was. To change one, correct it.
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

      {/* On a phone Save sticks above the tab bar (score-form-save-reach.md WI-3; index.css). */}
      <div className="save-bar">
        <Button type="submit" loading={save.isPending} w={{ base: '100%', sm: 'auto' }}>
          Save
        </Button>
      </div>
    </Stack>
  )

  return (
    <form
      ref={form}
      className="capture-form"
      onFocus={keepClearOfSave}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <Stack gap="sm">
        {recorded ? (
          <>
            {restoredAlert}
            {/* The recorded entry's remaining values: closed until asked for. */}
            <Accordion variant="separated">
              <Accordion.Item value="additional">
                <Accordion.Control>{heading}</Accordion.Control>
                <Accordion.Panel>{fields}</Accordion.Panel>
              </Accordion.Item>
            </Accordion>
          </>
        ) : (
          <>
            <SectionTitle>{heading}</SectionTitle>
            {restoredAlert}
            {fields}
          </>
        )}
      </Stack>
    </form>
  )
}

/** Scrolls a refusal into view, above the stuck Save: it may land off screen. */
function reveal(element: Element | null | undefined) {
  element?.scrollIntoView({ block: 'nearest' })
}

/**
 * The whole of the field a control belongs to, label and error message
 * included: all of it has to be clear of the stuck Save, not the control alone.
 */
function fieldOf(control: Element): Element {
  return control.closest('.flag-field, .mantine-InputWrapper-root') ?? control
}

/**
 * A field that takes focus is scrolled clear of the stuck Save and the header
 * (index.css sets how much room each needs). A frame later, so a tap lands on
 * what was under the finger before anything moves.
 */
function keepClearOfSave({ target }: FocusEvent<HTMLFormElement>) {
  if (!target.matches('input, select, textarea')) return
  requestAnimationFrame(() => reveal(fieldOf(target)))
}

function FlightCard({
  row,
  problems,
  onEdited,
  metrics,
  instruments,
  fixedSequence,
  removable,
  onChange,
  onRemove,
}: {
  row: FlightRow
  /** This row's problems: its flight number's (no metric) and its metrics'. */
  problems: Problem[]
  /** Called when a field is edited: the metric's name, or none for the flight number. */
  onEdited: (metric?: string) => void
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
                error={problems.find((p) => p.metric === undefined)?.message}
                onChange={(event) => {
                  const sequence = event.currentTarget.value
                  onEdited()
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
            error={problems.find((p) => p.metric === metric.name)?.message}
            onChange={(value) => {
              onEdited(metric.name)
              onChange((r) => ({ ...r, values: { ...r.values, [metric.name]: value } }))
            }}
          />
        ))}
      </Stack>
    </Card>
  )
}

/** The unit tag sits inside the box: tapping it enters the box like tapping anywhere else in it. */
function focusSiblingInput(event: MouseEvent<HTMLElement>) {
  // Text → the section → the box that holds the section and the input.
  event.currentTarget.parentElement?.parentElement?.querySelector('input')?.focus()
}

export function MetricInput({
  metric,
  instrument,
  value,
  onChange,
  label,
  required = false,
  error,
  enterNext = false,
}: {
  metric: MetricDefinition
  instrument?: DeclaredInstrument | null
  value: string
  onChange: (value: string) => void
  label?: string
  required?: boolean
  /** What is wrong with the value typed, shown against the field. */
  error?: string
  /** Enter moves to the next field rather than saving: a field must follow. */
  enterNext?: boolean
}) {
  const minutesId = useId()
  // Enter on a value saves the form, unless another field must follow.
  const enter = enterNext ? { enterKeyHint: 'next' as const, onKeyDown: nextOnEnter } : { enterKeyHint: 'go' as const }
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
        error={error}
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
        error={error}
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
      <Input.Wrapper label={base} description={description} labelProps={{ htmlFor: minutesId }}>
        <Group gap="xs" align="flex-start" wrap="nowrap" mt="2xs">
          <TextInput
            id={minutesId}
            aria-label={`${base} (min)`}
            inputMode="numeric"
            enterKeyHint="next"
            onKeyDown={nextOnEnter}
            autoComplete="off"
            flex="1 1 0"
            miw={0}
            rightSectionWidth={44}
            rightSectionPointerEvents="all"
            rightSection={
              <Text size="sm" c="dimmed" onClick={focusSiblingInput} style={{ cursor: 'text' }}>
                min
              </Text>
            }
            // The message sits under both boxes; the minutes are marked too,
            // since either half can be the wrong one. A failed save focuses
            // the seconds, which carry the reason.
            error={error !== undefined}
            value={parts.minutes}
            onChange={(event) => onChange(joinDuration(event.currentTarget.value, parts.seconds))}
          />
          <TextInput
            aria-label={`${base} (sec)`}
            inputMode="decimal"
            {...enter}
            autoComplete="off"
            placeholder={!required && assumed !== undefined ? `Blank counts as ${assumed}` : undefined}
            flex="1 1 0"
            miw={0}
            rightSectionWidth={44}
            rightSectionPointerEvents="all"
            rightSection={
              <Text size="sm" c="dimmed" onClick={focusSiblingInput} style={{ cursor: 'text' }}>
                sec
              </Text>
            }
            error={error}
            value={parts.seconds}
            onChange={(event) => onChange(joinDuration(parts.minutes, event.currentTarget.value))}
          />
        </Group>
        <Text size="xs" c="dimmed" mt="3xs">
          Seconds and decimals, under 60
        </Text>
      </Input.Wrapper>
    )
  }
  return (
    <TextInput
      label={text}
      description={description}
      inputMode="decimal"
      {...enter}
      autoComplete="off"
      placeholder={!required && assumed !== undefined ? `Blank counts as ${assumed}` : undefined}
      error={error}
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
  error,
  onChange,
}: {
  label: string
  hints: (string | undefined)[]
  required: boolean
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const hint = hints.filter(Boolean).join(' · ')
  // The problem first, as Mantine's own inputs read it.
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ')
  const choices = [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ]
  return (
    // Mantine's own label, description and error parts, so the flag reads
    // like the inputs around it.
    <Stack gap="2xs" className="flag-field">
      <Input.Label id={`${id}-label`} labelElement="div">
        {label}
      </Input.Label>
      {hint && <Input.Description id={`${id}-hint`}>{hint}</Input.Description>}
      <SegmentedControl
        fullWidth
        // The choice made fills in the primary colour, plain to see in sun.
        color="blue"
        aria-labelledby={`${id}-label`}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : undefined}
        // Outlined like an input in error, beside the message under it.
        style={error ? { outline: '1px solid var(--mantine-color-error)' } : undefined}
        value={value}
        onChange={onChange}
        data={required ? choices : [{ value: '', label: 'Not recorded' }, ...choices]}
      />
      {error && <Input.Error id={`${id}-error`}>{error}</Input.Error>}
    </Stack>
  )
}
