// The class's setup parameters as inputs, saved by the page's one Save
// (class-parameters-and-instruments.md WI-2). Each row
// shows the saved binding or default; edits are drafts until saved.
// PerRound values get an input for each drawn round (per-round-parameters.md WI-4).

import { Alert, Group, NativeSelect, Stack, Text, TextInput } from '@mantine/core'
import type { Schema } from '../api/client'
import { explainCommandFailure } from '../common/explainCommand'
import {
  currentValue,
  defaultFor,
  formatMeasured,
  initialInput,
  isParameterFrozen,
  isRoundFrozen,
  parameterDescription,
  roundDraftKey,
  roundParameterValues,
  setupParameters,
  type RoundParameterValue,
  type RoundValueSource,
  toTypedInput,
  unboundBeforeFlyingParameters,
  unboundSetupParameters,
  withoutValidDrafts,
} from './parameters'
import { parameterLabel, withParameterLabels, type ClassParameter } from '../common/parameterLabels'
import { SectionTitle } from '../shell/headings'

export function ParametersPanel({
  competition,
  drafts,
  problems,
  saveErrors,
  onChange,
}: {
  competition: Schema<'Competition'>
  /** The typed draft per parameter, keyed by name. */
  drafts: Record<string, string>
  /** Validation problems per parameter, keyed by name. */
  problems: Record<string, string | null>
  /** What the last save was refused with, per parameter. */
  saveErrors: Record<string, unknown>
  onChange: (name: string, value: string) => void
}) {
  const params = setupParameters(competition)
  const rounds = roundParameterValues(competition)
  // Draft-aware: a row with a valid value typed hides until Save binds it;
  // clearing the input reshows it.
  const setupMissing = withoutValidDrafts(competition, unboundSetupParameters(competition), drafts)
  const flyingMissing = withoutValidDrafts(competition, unboundBeforeFlyingParameters(competition), drafts)

  return (
    <Stack gap="md">
      <SectionTitle>Class values</SectionTitle>
      {(setupMissing.length > 0 || flyingMissing.length > 0) && (
        <Alert color="yellow" title="Values still needed" role="group">
          <Stack gap="2xs">
            {setupMissing.length > 0 && (
              <Text size="sm">
                Still to choose before the draw: {setupMissing.map((p) => parameterLabel(p)).join(', ')}. The draw can't
                go ahead until every setup value has one.
              </Text>
            )}
            {flyingMissing.length > 0 && (
              <Text size="sm">
                Can be chosen after the draw, but scoring and results wait until they are bound:{' '}
                {flyingMissing.map((p) => parameterLabel(p)).join(', ')}.
              </Text>
            )}
          </Stack>
        </Alert>
      )}
      {params.length === 0 && rounds.length === 0 && (
        <Text size="sm" c="dimmed">
          This class needs no values chosen.
        </Text>
      )}
      {params.map((param) => (
        <ParameterRow
          key={param.name}
          competition={competition}
          param={param}
          value={drafts[param.name] ?? initialInput(competition, param)}
          problem={problems[param.name] ?? null}
          saveError={saveErrors[param.name]}
          onChange={(value) => onChange(param.name, value)}
        />
      ))}
      {rounds.length > 0 && (
        <>
          <SectionTitle order={4} sub>
            Chosen for each round
          </SectionTitle>
          <Text size="sm" c="dimmed">
            Set these for a round as the day goes on. Blank keeps the value shown.
          </Text>
          {rounds.map((row) => {
            const key = roundDraftKey(row.parameter.name, row.phaseOrdinal, row.roundOrdinal)
            return (
              <RoundValueRow
                key={key}
                competition={competition}
                row={row}
                value={drafts[key] ?? (row.value ? toTypedInput(row.value) : '')}
                problem={problems[key] ?? null}
                saveError={saveErrors[key]}
                onChange={(value) => onChange(key, value)}
              />
            )
          })}
        </>
      )}
    </Stack>
  )
}

function ParameterRow({
  competition,
  param,
  value,
  problem,
  saveError,
  onChange,
}: {
  competition: Schema<'Competition'>
  param: ClassParameter
  value: string
  problem: string | null
  saveError: unknown
  onChange: (value: string) => void
}) {
  const fallback = defaultFor(param)
  const frozen = isParameterFrozen(competition, param)
  const help = parameterDescription(param)
  const kept = currentValue(competition, param)

  return (
    <Stack gap="xs" role="group" aria-label={`Value ${parameterLabel(param)}`}>
      <Text size="sm" fw={600}>
        {parameterLabel(param)}
        {!fallback && !frozen && (
          <Text span c="red" role="img" aria-label="Required field">
            {' *'}
          </Text>
        )}
      </Text>
      {help && <Text size="sm">{help}</Text>}
      {param.boundAt === 'BeforeFlying' && (
        <Text size="sm" c="dimmed">
          Can be changed after the draw.
        </Text>
      )}
      {frozen ? (
        <>
          <LockedValue param={param} value={kept} />
          <Text size="sm" c="dimmed">
            The draw has been accepted, so this value can no longer be changed.
          </Text>
        </>
      ) : (
        <ParameterInput param={param} name={parameterLabel(param)} value={value} kept={kept} onChange={onChange} />
      )}
      {problem && (
        <Text size="sm" c="red" role="alert">
          {problem}
        </Text>
      )}
      {saveError !== undefined && (
        <Alert color="red" role="alert" title="Couldn't save">
          {withParameterLabels(explainCommandFailure(saveError), competition.adoptedRules.definition.parameters)}
        </Alert>
      )}
    </Stack>
  )
}

function ParameterInput({
  param,
  name,
  value,
  kept,
  onChange,
}: {
  param: ClassParameter
  /** The field's display label, as the input's accessible name (no visible label). */
  name: string
  value: string
  /** What a blank input leaves in force: the binding, else the default. */
  kept: Schema<'MeasuredValue'> | null
  onChange: (value: string) => void
}) {
  const allowed = param.allowedValues ?? []
  const unit = unitOf(param)
  const withUnit = (text: string) => (unit ? `${text} ${unit}` : text)
  if (allowed.length > 0) {
    return (
      <NativeSelect
        aria-label={name}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        data={[
          { value: '', label: 'Choose' },
          ...allowed.map((v) => ({ value: toTypedInput(v), label: withUnit(formatMeasured(v)) })),
        ]}
        w={240}
      />
    )
  }
  if ((param.kind ?? 'Number') === 'Flag') {
    return (
      <NativeSelect
        aria-label={name}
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
    <Group gap="xs" wrap="nowrap" align="center">
      <TextInput
        aria-label={name}
        inputMode="decimal"
        autoComplete="off"
        placeholder={kept ? `Blank keeps ${withUnit(formatMeasured(kept))}` : undefined}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        w={240}
      />
      {unit && (
        <Text size="sm" c="dimmed">
          {unit}
        </Text>
      )}
    </Group>
  )
}

const unitOf = (param: ClassParameter) => param.unit?.trim() || null

/** A value that can no longer change: read, not offered as a faint input (screen-polish.md WI-3). */
function LockedValue({ param, value }: { param: ClassParameter; value: Schema<'MeasuredValue'> | null }) {
  const unit = unitOf(param)
  const text = value ? formatMeasured(value) : ''
  return <Text>{text ? (unit ? `${text} ${unit}` : text) : 'No value'}</Text>
}

const SOURCE_NOTE: Record<RoundValueSource, string> = {
  Round: 'Set for this round.',
  Competition: 'Set for the whole competition, unless changed for this round.',
  Default: 'Using the class default, unless changed for this round.',
  Unset: 'No value yet.',
}

/** The same, once the round is locked: nothing left to change. `Unset` says only "No value". */
const LOCKED_SOURCE_NOTE: Record<RoundValueSource, string> = {
  Round: 'Set for this round.',
  Competition: 'Set for the whole competition.',
  Default: 'Using the class default.',
  Unset: '',
}

function RoundValueRow({
  competition,
  row,
  value,
  problem,
  saveError,
  onChange,
}: {
  competition: Schema<'Competition'>
  row: RoundParameterValue
  value: string
  problem: string | null
  saveError: unknown
  onChange: (value: string) => void
}) {
  const { parameter: param, phaseOrdinal, roundOrdinal } = row
  const label = parameterLabel(param)
  const where = competition.phases.length > 1 ? `phase ${phaseOrdinal}, round ${roundOrdinal}` : `round ${roundOrdinal}`
  const frozen = isRoundFrozen(competition, phaseOrdinal, roundOrdinal)
  const help = parameterDescription(param)

  return (
    <Stack gap="xs" role="group" aria-label={`Value ${label}, ${where}`}>
      <Text size="sm" fw={600}>
        {label} · Round {roundOrdinal}
      </Text>
      {help && <Text size="sm">{help}</Text>}
      {!(frozen && row.source === 'Unset') && (
        <Text size="sm" c="dimmed">
          {(frozen ? LOCKED_SOURCE_NOTE : SOURCE_NOTE)[row.source]}
        </Text>
      )}
      {frozen ? (
        <>
          <LockedValue param={param} value={row.value} />
          <Text size="sm" c="dimmed">
            This round has started, so its value can no longer be changed.
          </Text>
        </>
      ) : (
        <ParameterInput param={param} name={`${label}, ${where}`} value={value} kept={row.value} onChange={onChange} />
      )}
      {problem && (
        <Text size="sm" c="red" role="alert">
          {problem}
        </Text>
      )}
      {saveError !== undefined && (
        <Alert color="red" role="alert" title="Couldn't save">
          {withParameterLabels(explainCommandFailure(saveError), competition.adoptedRules.definition.parameters)}
        </Alert>
      )}
    </Stack>
  )
}
