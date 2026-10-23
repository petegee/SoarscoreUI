// Correcting a recorded value (score-capture.md WI-9).
// Capture is first-value-only, so a correction is one `amend-measurement`
// with a reason, kept beside the original. `by` is the signed-in person's
// name from /who-am-i, asked for only when SoarScore has none.

import { Alert, Button, NativeSelect, Stack, Text, TextInput, Textarea, Title } from '@mantine/core'
import { useRef, useState } from 'react'
import { formatValue, metricLabelFor, metricName } from '../common/metricDisplay'
import { instrumentFor, isSingleFlight, parseSequence, toMeasured, type DeclaredInstrument } from './typed'
import type { SaveTarget } from './capture'
import type { TaskDefinition } from '../common/taskRounds'
import { MetricInput } from './CaptureForm'
import { nextOnEnter } from './formKeys'
import { blankAmend, type AmendDraft, type Draft } from './draft'
import { explainCaptureFailure } from './explainCapture'
import { useAmendMeasurement } from './queries'

export function AmendForm({
  task,
  target,
  entryId,
  draft,
  update,
  personName,
  instruments = [],
}: {
  task: TaskDefinition
  target: SaveTarget
  entryId: string
  draft: Draft
  update: (change: (draft: Draft) => Draft) => void
  personName: string | null
  /** The competition's declared tapes, for offering their readings. */
  instruments?: readonly DeclaredInstrument[]
}) {
  const amend = useAmendMeasurement()
  // Set while a correction is in flight, so a second Enter can't send it twice.
  const sending = useRef(false)
  const [problem, setProblem] = useState<string>()
  const [done, setDone] = useState<string>()
  const form = draft.amend

  if (!form) {
    return (
      <Stack gap="xs" align="flex-start">
        {done && (
          <Alert color="green" role="status" title="Corrected" w="100%">
            {done}
          </Alert>
        )}
        <Button
          variant="light"
          onClick={() => {
            setDone(undefined)
            update((d) => ({ ...d, amend: blankAmend(task) }))
          }}
        >
          Correct a recorded value…
        </Button>
      </Stack>
    )
  }

  const metric = task.metrics.find((m) => m.name === form.metric) ?? task.metrics[0]
  const single = isSingleFlight(task)
  const set = (change: Partial<AmendDraft>) =>
    update((d) => ({ ...d, amend: { ...(d.amend ?? blankAmend(task)), ...change } }))

  const submit = () => {
    if (sending.current) return
    const sequence = single ? 1 : parseSequence(form.sequence)
    const newValue = metric ? toMeasured(metric, form.value) : undefined
    const by = (personName ?? form.by).trim()
    if (sequence === undefined) return setProblem('Which flight? Give its number: 1, 2, 3…')
    if (!metric || !newValue || newValue === 'invalid') return setProblem('Give the correct value.')
    if (!form.reason.trim()) return setProblem('Say why the value is being corrected.')
    if (!by) return setProblem('Say who is making the correction.')
    setProblem(undefined)
    const declared = instrumentFor(instruments, metric.name)
    sending.current = true
    amend.mutate(
      {
        target,
        body: {
          entryRef: { value: entryId },
          flightSequence: sequence,
          metric: metric.name,
          newValue,
          reason: form.reason.trim(),
          by,
          ...(declared ? { instrument: declared.instrument, changeInstrument: true } : { changeInstrument: false }),
        },
      },
      {
        onSuccess: () => {
          setDone(`Flight ${sequence}, ${metricName(metric.name).toLowerCase()} is now ${formatValue(newValue)}.`)
          update((d) => ({ ...d, amend: undefined }))
        },
        onSettled: () => {
          sending.current = false
        },
      },
    )
  }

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
          Correct a recorded value
        </Title>
        <Text size="sm" c="dimmed">
          The value first recorded is kept with the correction and its reason.
        </Text>
        {!single && (
          <TextInput
            label="Flight number"
            inputMode="numeric"
            enterKeyHint="next"
            onKeyDown={nextOnEnter}
            autoComplete="off"
            w={120}
            value={form.sequence}
            onChange={(event) => set({ sequence: event.currentTarget.value })}
          />
        )}
        <NativeSelect
          label="Measurement"
          value={metric?.name ?? ''}
          data={task.metrics.map((m) => ({
            value: m.name,
            label: metricLabelFor(m, instrumentFor(instruments, m.name)),
          }))}
          onChange={(event) => set({ metric: event.currentTarget.value, value: '' })}
        />
        {metric && (
          <MetricInput
            metric={metric}
            instrument={instrumentFor(instruments, metric.name)}
            label="Correct value"
            required
            value={form.value}
            onChange={(value) => set({ value })}
          />
        )}
        <Textarea
          label="Why"
          description="Kept with the correction"
          withAsterisk
          autosize
          minRows={2}
          value={form.reason}
          onChange={(event) => set({ reason: event.currentTarget.value })}
        />
        {personName ? (
          <Text size="sm" c="dimmed">
            Recorded as corrected by {personName}.
          </Text>
        ) : (
          <TextInput
            label="Your name"
            autoComplete="name"
            enterKeyHint="go"
            withAsterisk
            value={form.by}
            onChange={(event) => set({ by: event.currentTarget.value })}
          />
        )}
        {problem && (
          <Alert color="red" role="alert">
            {problem}
          </Alert>
        )}
        {amend.isError && (
          <Alert color="red" role="alert" title="Not corrected">
            {explainCaptureFailure(amend.error)}
          </Alert>
        )}
        <Stack gap="xs" align="flex-start">
          <Button type="submit" loading={amend.isPending}>
            Correct it
          </Button>
          <Button variant="default" onClick={() => update((d) => ({ ...d, amend: undefined }))}>
            Cancel
          </Button>
        </Stack>
      </Stack>
    </form>
  )
}
