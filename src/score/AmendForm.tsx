// Correcting a recorded value (score-capture.md WI-9).
// Capture is first-value-only, so a correction is one `amend-measurement`
// with a reason, kept beside the original. `by` is the signed-in person's
// name from /who-am-i, asked for only when SoarScore has none.

import { Alert, Button, NativeSelect, Stack, Text, TextInput, Textarea } from '@mantine/core'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { formatValue, metricLabelFor, metricName } from '../common/metricDisplay'
import { instrumentFor, isSingleFlight, parseSequence, toMeasured, type DeclaredInstrument } from './typed'
import type { SaveTarget } from './capture'
import type { TaskDefinition } from '../common/taskRounds'
import { MetricInput } from './CaptureForm'
import { focusFirstInvalid, nextOnEnter } from './formFocus'
import { blankAmend, type AmendDraft, type Draft } from './draft'
import { explainCaptureFailure } from './explainCapture'
import { useAmendMeasurement } from './queries'
import { SectionTitle } from '../shell/headings'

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
  // What can't be sent yet, each against its own field (engineering-rigour.md WI-1).
  const [problems, setProblems] = useState<Partial<Record<'sequence' | 'value' | 'reason' | 'by', string>>>({})
  const formElement = useRef<HTMLFormElement>(null)
  const [done, setDone] = useState<string>()
  const form = draft.amend

  // Bring the form into view when it opens, whichever button opened it: the
  // recorded values card above, or the "Correct it to…" panel below.
  useEffect(() => {
    if (form) formElement.current?.scrollIntoView({ block: 'nearest' })
  }, [form])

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
            setProblems({})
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
  const set = (change: Partial<AmendDraft>) => {
    // A field's problem goes once it is edited (a new measurement clears its value).
    setProblems((p) => ({
      ...p,
      ...('sequence' in change && { sequence: undefined }),
      ...(('value' in change || 'metric' in change) && { value: undefined }),
      ...('reason' in change && { reason: undefined }),
      ...('by' in change && { by: undefined }),
    }))
    update((d) => ({ ...d, amend: { ...(d.amend ?? blankAmend(task)), ...change } }))
  }

  const submit = () => {
    if (sending.current) return
    const sequence = single ? 1 : parseSequence(form.sequence)
    const newValue = metric ? toMeasured(metric, form.value) : undefined
    const by = (personName ?? form.by).trim()
    const found = {
      sequence: sequence === undefined ? 'Which flight? Give its number: 1, 2, 3…' : undefined,
      value: !metric || !newValue || newValue === 'invalid' ? 'Give the correct value.' : undefined,
      reason: form.reason.trim() ? undefined : 'Say why the value is being corrected.',
      by: by ? undefined : 'Say who is making the correction.',
    }
    if (sequence === undefined || !metric || !newValue || newValue === 'invalid' || !by || !form.reason.trim()) {
      // Rendered first, so the fields are marked before focus goes to the first.
      flushSync(() => setProblems(found))
      focusFirstInvalid(formElement.current)
      return
    }
    setProblems({})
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
      ref={formElement}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <Stack gap="sm">
        <SectionTitle>Correct a recorded value</SectionTitle>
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
            error={problems.sequence}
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
            // "Why" must follow, so Enter moves on rather than saving.
            enterNext
            value={form.value}
            error={problems.value}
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
          error={problems.reason}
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
            error={problems.by}
            onChange={(event) => set({ by: event.currentTarget.value })}
          />
        )}
        {Object.values(problems).some(Boolean) && (
          <Alert color="red" role="alert" title="Not sent">
            Fix the marked {Object.values(problems).filter(Boolean).length === 1 ? 'field' : 'fields'} above first.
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
          <Button
            variant="default"
            onClick={() => {
              setProblems({})
              update((d) => ({ ...d, amend: undefined }))
            }}
          >
            Cancel
          </Button>
        </Stack>
      </Stack>
    </form>
  )
}
