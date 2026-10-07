// The class's setup parameters, bound by the organiser
// (kanban/in-progress/class-parameters-and-instruments.md WI-2). One Save per
// parameter sends one /bind-parameter (law 5).

import { Alert, Button, Group, NativeSelect, Stack, Text, TextInput, Title } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure } from './explainCommand'
import {
  bindingFor,
  defaultFor,
  formatDefault,
  formatMeasured,
  isParameterFrozen,
  parameterLabel,
  perRoundParameters,
  setupParameters,
  type ClassParameter,
  type MeasuredValue,
} from './parameters'
import { useBindParameter } from './queries'

export function ParametersPanel({
  competitionId,
  competition,
  personName,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  personName: string | null
}) {
  const params = setupParameters(competition)
  const perRound = perRoundParameters(competition)

  return (
    <Stack gap="md">
      <Title order={2} size="h3">
        Class values
      </Title>
      {params.length === 0 && perRound.length === 0 && (
        <Text size="sm" c="dimmed">
          This class needs no values chosen.
        </Text>
      )}
      {params.map((param) => (
        <ParameterRow
          key={param.name}
          competitionId={competitionId}
          competition={competition}
          param={param}
          personName={personName}
        />
      ))}
      {perRound.length > 0 && (
        <Text size="sm" c="dimmed">
          {perRound.length} {perRound.length === 1 ? 'value is' : 'values are'} chosen during the day (
          {perRound.map((p) => p.name).join(', ')}).
        </Text>
      )}
    </Stack>
  )
}

function ParameterRow({
  competitionId,
  competition,
  param,
  personName,
}: {
  competitionId: string
  competition: Schema<'Competition'>
  param: ClassParameter
  personName: string | null
}) {
  const binding = bindingFor(competition, param.name)
  const fallback = defaultFor(param)
  const frozen = isParameterFrozen(competition, param)
  const bind = useBindParameter(competitionId)

  const [typed, setTyped] = useState(() =>
    binding ? toTyped(binding.boundValue) : fallback ? toTyped(fallback) : '',
  )
  const [by, setBy] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const current = binding
    ? `Bound: ${formatMeasured(binding.boundValue)} by ${binding.by}`
    : fallback
      ? `Class default: ${formatDefault(fallback)}`
      : 'Needs a value'
  const changed = typed !== (binding ? toTyped(binding.boundValue) : (fallback ? toTyped(fallback) : ''))
  const effectiveBy = (personName ?? by).trim()

  const save = () => {
    const value = toMeasured(param, typed)
    if (value === 'invalid') {
      setProblem(param.kind === 'Flag' ? 'Choose yes or no.' : 'Enter a number.')
      return
    }
    if (value === undefined) {
      setProblem('Enter a value: this parameter has no default to fall back to.')
      return
    }
    if (!effectiveBy) {
      setProblem('Give your name so the record shows who did this.')
      return
    }
    setProblem(null)
    bind.mutate({ parameterName: param.name, value, by: effectiveBy })
  }

  return (
    <Stack gap="xs" role="group" aria-label={`Value ${param.name}`}>
      <Text size="sm" fw={600}>
        {parameterLabel(param)}
      </Text>
      <Text size="sm" c="dimmed">
        {current}
        {param.boundAt === 'BeforeFlying' ? ' · Can be changed after the draw.' : ''}
      </Text>
      {frozen ? (
        <Text size="sm" c="dimmed">
          The draw has been accepted, so this value can no longer be changed.
        </Text>
      ) : (
        <>
          <ParameterInput param={param} value={typed} onChange={setTyped} />
          {personName ? (
            <Text size="sm" c="dimmed">
              Recorded as {personName}.
            </Text>
          ) : (
            <TextInput label="Your name" value={by} onChange={(e) => setBy(e.currentTarget.value)} w={240} />
          )}
          {problem && (
            <Text size="sm" c="red" role="alert">
              {problem}
            </Text>
          )}
          {bind.isError && (
            <Alert color="red" role="alert" title="Couldn't save">
              {explainCommandFailure(bind.error)}
            </Alert>
          )}
          <Group gap="sm">
            <Button size="xs" variant="light" disabled={!changed} loading={bind.isPending} onClick={save}>
              Save
            </Button>
            {bind.isSuccess && !changed && (
              <Text size="sm" c="dimmed" role="status">
                Saved.
              </Text>
            )}
          </Group>
        </>
      )}
    </Stack>
  )
}

function ParameterInput({
  param,
  value,
  onChange,
}: {
  param: ClassParameter
  value: string
  onChange: (value: string) => void
}) {
  const allowed = param.allowedValues ?? []
  if (allowed.length > 0) {
    return (
      <NativeSelect
        label="Value"
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        data={[{ value: '', label: 'Choose' }, ...allowed.map((v) => ({ value: toTyped(v), label: formatMeasured(v) }))]}
        w={240}
      />
    )
  }
  if ((param.kind ?? 'Number') === 'Flag') {
    return (
      <NativeSelect
        label="Value"
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        data={[
          { value: '', label: 'Choose' },
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ]}
        w={240}
      />
    )
  }
  return (
    <TextInput
      label="Value"
      inputMode="decimal"
      autoComplete="off"
      placeholder={param.defaultValue ? `Blank keeps ${formatMeasured(param.defaultValue)}` : undefined}
      value={value}
      onChange={(e) => onChange(e.currentTarget.value)}
      w={240}
    />
  )
}

function toTyped(value: MeasuredValue): string {
  if (value.kind === 'Flag') return value.flag ? 'yes' : 'no'
  return value.number == null ? '' : String(value.number)
}

function toMeasured(param: ClassParameter, typed: string): MeasuredValue | undefined | 'invalid' {
  const kind = param.kind ?? 'Number'
  if (typed === '') return undefined
  if (kind === 'Flag') {
    if (typed === 'yes') return { kind: 'Flag', flag: true }
    if (typed === 'no') return { kind: 'Flag', flag: false }
    return 'invalid'
  }
  const number = Number(typed.replace(',', '.'))
  if (!Number.isFinite(number)) return 'invalid'
  return { kind: 'Number', number }
}
