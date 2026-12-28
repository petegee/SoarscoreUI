// Making the draw (draw-review.md WI-3). The class decides
// whether a task is chosen for each round and the minimum group size; the
// organiser may ask for larger groups (or, where the class scores
// individually, opt into smaller ones). One Draw sends one /draw-phase (law 5).

import { Alert, Button, Checkbox, NativeSelect, NumberInput, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { AnchorLink } from '../shell/links'
import {
  describeDummyGroupSizes,
  describeGroupSizes,
  drawShape,
  groupSizeInfo,
  localGroupFieldErrors,
  offendingGroupField,
  previewGroupSizes,
  shapingSize,
  suggestEvenSize,
} from './draw'
import { explainCommandFailure } from '../common/explainCommand'
import { parameterLabel, withParameterLabels } from '../common/parameterLabels'
import { unboundBeforeFlyingParameters, unboundSetupParameters } from './parameters'
import { useDrawPhase } from './queries'

const DUMMY_OPTIONS: { value: Schema<'DummySetting'>; label: string }[] = [
  { value: 'Off', label: 'No dummies' },
  { value: 'Drawn', label: 'The draw picks who flies each dummy' },
  { value: 'Open', label: 'The Contest Director fills each dummy on the day' },
]

export function MakeDrawForm({
  competitionId,
  competition,
}: {
  competitionId: string
  competition: Schema<'Competition'>
}) {
  const shape = drawShape(competition)
  const group = groupSizeInfo(competition)
  const setupMissing = unboundSetupParameters(competition)
  const flyingMissing = unboundBeforeFlyingParameters(competition)
  const [rounds, setRounds] = useState<number | ''>('')
  const [taskRefs, setTaskRefs] = useState<string[]>([])
  const [groupSize, setGroupSize] = useState<number | ''>(group?.prefill ?? '')
  const [taskSizes, setTaskSizes] = useState<(number | '')[]>(() =>
    (group?.perTask ?? []).map((task) => task.minimum ?? ''),
  )
  const [splitField, setSplitField] = useState(false)
  const [dummies, setDummies] = useState<Schema<'DummySetting'>>('Off')
  const draw = useDrawPhase(competitionId)
  // An unbound size names its parameter as Class values does, never by its
  // wire name (draw-group-size review, 2026-10-23).
  const sizeParameter = (name: string | null): string => {
    const declared = (competition.adoptedRules.definition.parameters ?? []).find((p) => p.name === name)
    return declared ? parameterLabel(declared) : (name ?? 'a value')
  }

  if (!shape) {
    return <Text c="dimmed">This competition's class has no further phase to draw.</Text>
  }

  if (shape.unsupported !== null) {
    return (
      <Alert color="yellow" title="The draw doesn't support this phase yet" role="group">
        <Text size="sm">
          This phase declares more than one task for a fixed sequence, and the draw has no rule for choosing within it.
        </Text>
      </Alert>
    )
  }

  const eligible = (competition.competitors ?? []).filter((c) => !c.withdrawnAt).length
  const roundCount = typeof rounds === 'number' && rounds >= 1 ? Math.floor(rounds) : 0
  const chosen = Array.from({ length: roundCount }, (_, i) => taskRefs[i] ?? '')
  // A multi-task phase sizes each task-round from its own input, one per
  // definition task broadcast across rounds (the engine's round-major array
  // also allows round-varying sizes, which prescription covers). Anything
  // else keeps the single size.
  const isMultiTaskSizes =
    !shape.chooseTasks && group !== undefined && !group.individualScoring && group.perTask.length > 1
  const perTaskSizes = group?.perTask.map((task, i) => taskSizes[i] ?? task.minimum ?? '') ?? []
  // A cleared size omits the knob: the draw falls back to previous behaviour —
  // except an opted-in split, which needs a size to mean anything.
  // Anything typed must be an integer of at least 2 (law 5: one Draw, one command).
  const sizeRelevant = group !== undefined && (!group.individualScoring || splitField)
  const blankOk = group !== undefined && !group.individualScoring
  const groupSizeOk =
    !sizeRelevant ||
    (groupSize === '' ? blankOk : typeof groupSize === 'number' && Number.isInteger(groupSize) && groupSize >= 2)
  const taskSizesOk = perTaskSizes.every(
    (size) => size === '' || (typeof size === 'number' && Number.isInteger(size) && size >= 2),
  )
  const sizedDraw = sizeRelevant && typeof groupSize === 'number' && groupSizeOk
  const ready =
    roundCount > 0 &&
    (isMultiTaskSizes ? taskSizesOk : groupSizeOk) &&
    setupMissing.length === 0 &&
    (!shape.chooseTasks || chosen.every((code) => code !== ''))
  const targetGroupSize = !isMultiTaskSizes && sizedDraw && typeof groupSize === 'number' ? groupSize : undefined
  // Round-major, one entry per task-round; null falls back to that
  // task-round's class minimum. Omitted entirely when every input is blank.
  const taskSizeValues = perTaskSizes.map((size) => (typeof size === 'number' ? size : undefined))
  const targetGroupSizes =
    isMultiTaskSizes && roundCount > 0 && taskSizesOk && !taskSizeValues.every((size) => size === undefined)
      ? Array.from({ length: roundCount * perTaskSizes.length }, (_, k) => {
          const size = taskSizeValues[k % perTaskSizes.length]
          return size === undefined ? null : size
        })
      : undefined
  // A SHALL minimum the organiser must not go below; anything softer (or an
  // operational split) may suggest down to pairs. Unknown (an unbound
  // parameter) offers no suggestion: anything lower may be refused.
  const minAllowed =
    !group || group.individualScoring || group.enforcement === 'Should' ? 2 : (group.minimum ?? Number.MAX_SAFE_INTEGER)
  const options = [
    { value: '', label: 'Choose a task' },
    ...shape.tasks.map((task) => ({ value: task.code, label: task.name })),
  ]
  // A group-size refusal names the offending input: the alert carries its
  // label, and the input itself gets the red border with a short correction.
  // Both clear as soon as the typed size would pass, without needing a
  // resubmit; other refusals stay until the next Draw. The same checks run
  // proactively on the typed sizes, so dipping below a SHALL minimum marks
  // the control and raises the alert before anything is sent.
  const offending = draw.isError ? offendingGroupField(draw.error, group, isMultiTaskSizes) : undefined
  const groupFieldError = draw.isError
    ? offendingGroupField(draw.error, group, isMultiTaskSizes, {
        singleValue: groupSize,
        taskValues: taskSizeValues,
      })
    : undefined
  const showAlert = draw.isError && (!offending || groupFieldError !== undefined)
  const drawAlert = showAlert
    ? withParameterLabels(explainCommandFailure(draw.error), competition.adoptedRules.definition.parameters)
    : undefined
  const drawAlertText = drawAlert && offending ? `${offending.label}: ${drawAlert}` : drawAlert
  // The single input is only validated while it is shown: the grouped size,
  // or the opted-in split for individually-scored classes.
  const singleShown = group !== undefined && (group.individualScoring ? splitField : !isMultiTaskSizes)
  const localErrors = localGroupFieldErrors(
    group,
    isMultiTaskSizes,
    singleShown ? groupSize : '',
    isMultiTaskSizes ? taskSizeValues : [],
  )
  const localByKey = new Map(localErrors.map((e) => [e.taskCode ?? '', e]))
  // A still-applicable refusal wins per input; otherwise the proactive check.
  const fieldInputError = (taskCode: string | undefined): string | undefined =>
    (groupFieldError && groupFieldError.taskCode === taskCode ? groupFieldError.inputError : undefined) ??
    localByKey.get(taskCode ?? '')?.inputError
  const localAlertText =
    localErrors.length > 0 ? localErrors.map((e) => `${e.label}: ${e.inputError}`).join(' ') : undefined
  const alertText = showAlert ? drawAlertText : localAlertText

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!ready) return
        draw.mutate({
          rounds: roundCount,
          taskRefs: shape.chooseTasks ? chosen : undefined,
          targetGroupSize,
          targetGroupSizes,
          dummies,
        })
      }}
    >
      <Stack gap="md">
        <Text size="sm">
          SoarScore groups the {eligible} entered {eligible === 1 ? 'competitor' : 'competitors'} so that every pair
          meets as evenly as it can. You review the draw before accepting it.
        </Text>
        <BackToBackNote competitionId={competitionId} allowBackToBacks={competition.allowBackToBacks ?? false} />

        {setupMissing.length > 0 && (
          <Alert color="yellow" title="Values still needed" role="group">
            <Text size="sm">
              Choose {setupMissing.map((p) => parameterLabel(p)).join(', ')} under Class values first: the draw can't go
              ahead until every setup value has one.
            </Text>
          </Alert>
        )}
        {flyingMissing.length > 0 && (
          <Text size="sm" c="dimmed">
            {flyingMissing.map((p) => parameterLabel(p)).join(', ')} can be chosen after the draw, but scoring and
            results wait until {flyingMissing.length === 1 ? 'it is' : 'they are'} bound.
          </Text>
        )}

        <NumberInput
          label="Rounds"
          description={shape.maxRounds ? `At most ${shape.maxRounds}` : undefined}
          min={1}
          max={shape.maxRounds}
          allowDecimal={false}
          allowNegative={false}
          inputMode="numeric"
          value={rounds}
          onChange={(value) => setRounds(typeof value === 'number' ? value : '')}
          w={160}
        />

        {shape.chooseTasks ? (
          roundCount > 0 && (
            <Stack gap="xs">
              <Text size="sm" fw={500}>
                Task for each round
              </Text>
              {shape.distinctTasks && (
                <Text size="xs" c="dimmed">
                  This class needs a different task every round.
                </Text>
              )}
              {chosen.map((code, index) => (
                <NativeSelect
                  key={index}
                  label={`Round ${index + 1}`}
                  data={options}
                  value={code}
                  onChange={(event) => {
                    const next = [...chosen]
                    next[index] = event.currentTarget.value
                    setTaskRefs(next)
                  }}
                />
              ))}
            </Stack>
          )
        ) : (
          <Text size="sm" c="dimmed">
            Every round flies {shape.tasks.map((task) => task.name).join(', ')}.
          </Text>
        )}

        {group &&
          !group.individualScoring &&
          (isMultiTaskSizes ? (
            <Stack gap="xs">
              <Text size="sm" fw={500}>
                Group size for each task
              </Text>
              <Text size="xs" c="dimmed">
                Each task draws its own groups. Leave a task blank for its class minimum.
              </Text>
              {group.perTask.map((task, i) => (
                <NumberInput
                  key={task.code}
                  label={`Group size — ${task.name}`}
                  description={
                    task.minimum !== null
                      ? task.enforcement === 'Should'
                        ? `Class advisory minimum ${task.minimum} — a smaller size still draws, with a recorded warning.`
                        : `Class minimum ${task.minimum}.`
                      : `The class takes its size from ${sizeParameter(task.paramName)} — choose it under Class values first.`
                  }
                  min={2}
                  allowDecimal={false}
                  allowNegative={false}
                  inputMode="numeric"
                  value={perTaskSizes[i] ?? ''}
                  onChange={(value) => {
                    const next = [...perTaskSizes]
                    next[i] = typeof value === 'number' ? value : ''
                    setTaskSizes(next)
                  }}
                  w={160}
                  error={fieldInputError(task.code)}
                />
              ))}
              <MultiTaskShapePreview
                eligible={eligible}
                perTask={group.perTask}
                sizes={taskSizeValues}
                sizeParameter={sizeParameter}
              />
            </Stack>
          ) : (
            <Stack gap="xs">
              <NumberInput
                label="Group size"
                description={
                  group.minimum !== null
                    ? group.enforcement === 'Should'
                      ? `Class advisory minimum ${group.minimum} — a smaller size still draws, with a recorded warning.`
                      : `Class minimum ${group.minimum}.`
                    : `The class takes its size from ${sizeParameter(group.paramName)} — choose it under Class values first.`
                }
                min={2}
                allowDecimal={false}
                allowNegative={false}
                inputMode="numeric"
                value={groupSize}
                onChange={(value) => setGroupSize(typeof value === 'number' ? value : '')}
                w={160}
                error={fieldInputError(undefined)}
              />
              {targetGroupSize !== undefined && dummies !== 'Off' ? (
                <Text size="sm" c="dimmed" role="status">
                  {describeDummyGroupSizes(eligible, targetGroupSize)} from {eligible}{' '}
                  {eligible === 1 ? 'competitor' : 'competitors'}.
                </Text>
              ) : targetGroupSize !== undefined ? (
                <ShapePreview
                  eligible={eligible}
                  target={targetGroupSize}
                  minAllowed={minAllowed}
                  minimum={group.minimum}
                  enforcement={group.enforcement}
                />
              ) : (
                group.minimum !== null && (
                  <Text size="sm" c="dimmed">
                    Blank draws from the class minimum.
                  </Text>
                )
              )}
            </Stack>
          ))}

        {group?.individualScoring && (
          <Stack gap="xs">
            <Checkbox
              label="Fly in smaller groups"
              description="This class scores individually, so groups manage flying order only."
              checked={splitField}
              onChange={(event) => setSplitField(event.currentTarget.checked)}
            />
            {splitField && (
              <>
                <NumberInput
                  label="Group size"
                  min={2}
                  allowDecimal={false}
                  allowNegative={false}
                  inputMode="numeric"
                  value={groupSize}
                  onChange={(value) => setGroupSize(typeof value === 'number' ? value : '')}
                  w={160}
                  error={fieldInputError(undefined)}
                />
                {targetGroupSize !== undefined && dummies !== 'Off' && (
                  <Text size="sm" c="dimmed" role="status">
                    {describeDummyGroupSizes(eligible, targetGroupSize)} from {eligible}{' '}
                    {eligible === 1 ? 'competitor' : 'competitors'}.
                  </Text>
                )}
                {targetGroupSize !== undefined && dummies === 'Off' && (
                  <ShapePreview
                    eligible={eligible}
                    target={targetGroupSize}
                    minAllowed={minAllowed}
                    minimum={null}
                    enforcement="Shall"
                  />
                )}
              </>
            )}
          </Stack>
        )}

        <NativeSelect
          label="Dummies"
          description="A dummy is a placeholder that makes up the one short group so its pilots have someone to be scored against. It is not a competitor and never scores for whoever flies it."
          data={DUMMY_OPTIONS}
          value={dummies}
          onChange={(event) => setDummies(event.currentTarget.value as Schema<'DummySetting'>)}
        />

        {alertText && (
          <Alert color="red" role="alert">
            {alertText}
          </Alert>
        )}

        <Button type="submit" disabled={!ready} loading={draw.isPending} style={{ alignSelf: 'flex-start' }}>
          Draw
        </Button>
      </Stack>
    </form>
  )
}

/**
 * The back-to-back policy shaping this draw, as context — it is chosen under
 * Setup, so the form links back there instead of sending a second command
 * (law 5: one Draw, one /draw-phase).
 */
function BackToBackNote({ competitionId, allowBackToBacks }: { competitionId: string; allowBackToBacks: boolean }) {
  return (
    <Text size="sm" c="dimmed">
      {allowBackToBacks
        ? 'Back-to-back flights are allowed: a pilot may fly the last group of one round and the first group of the next.'
        : 'Back-to-back flights are prevented: the draw keeps pilots out of the last group of one round and the first group of the next, where it can.'}{' '}
      <AnchorLink to="/competitions/$competitionId/organise" params={{ competitionId }} underline="always">
        Change this under Details &amp; settings
      </AnchorLink>
      .
    </Text>
  )
}

/**
 * What a size draws from the eligible field, plus the nearest smaller size
 * that lands no group bigger than the requested one — where one exists. The
 * size is a shaping target, not a cap, so the uneven case names its
 * alternative instead of surprising after the draw.
 */
function ShapePreview({
  eligible,
  target,
  minAllowed,
  minimum,
  enforcement,
}: {
  eligible: number
  target: number
  minAllowed: number
  /** The class minimum, null for an operational split or an unbound one. */
  minimum: number | null
  enforcement: 'Shall' | 'Should'
}) {
  const shaping = shapingSize(target, eligible, minimum, enforcement)
  const suggestion = shaping.keepsClassMinimum ? null : suggestEvenSize(eligible, target, minAllowed)
  const competitors = `${eligible} ${eligible === 1 ? 'competitor' : 'competitors'}`
  return (
    <>
      <Text size="sm" c="dimmed" role="status">
        {!shaping.keepsClassMinimum
          ? `${describeGroupSizes(previewGroupSizes(eligible, target))} from ${competitors}.`
          : target === shaping.size
            ? `The field is smaller than the advisory minimum (${shaping.size}), so the draw records a warning: ${describeGroupSizes(previewGroupSizes(eligible, shaping.size))} from ${competitors}.`
            : `${target} is bigger than the field, so the draw keeps the class minimum (${shaping.size}) and records a warning: ${describeGroupSizes(previewGroupSizes(eligible, shaping.size))} from ${competitors}.`}
      </Text>
      {suggestion !== null && (
        <Text size="sm" c="dimmed">
          {suggestion} would give {describeGroupSizes(previewGroupSizes(eligible, suggestion))}
          {minimum !== null && enforcement === 'Should' && suggestion < minimum
            ? `, below the advisory minimum (${minimum}), so it draws with a recorded warning.`
            : '.'}
        </Text>
      )}
    </>
  )
}

/**
 * Per-task shapes for a multi-task phase: each task draws its own groups from
 * its own input, so each line previews what that task's size draws — flagging
 * the tasks a typed size would breach. All blank draws every task from its
 * own class minimum.
 */
function MultiTaskShapePreview({
  eligible,
  perTask,
  sizes,
  sizeParameter,
}: {
  eligible: number
  perTask: NonNullable<ReturnType<typeof groupSizeInfo>>['perTask']
  sizes: (number | undefined)[]
  sizeParameter: (name: string | null) => string
}) {
  const allBlank = sizes.every((size) => size === undefined)
  return (
    <Stack gap="3xs" role="status">
      {allBlank && (
        <Text size="sm" c="dimmed">
          Blank draws each task from its own minimum (
          {perTask.map((task) => `${task.name} ${task.minimum ?? '?'}`).join(', ')}).
        </Text>
      )}
      {perTask.map((task, i) => {
        const size = sizes[i] ?? task.minimum ?? undefined
        if (size === undefined) {
          return (
            <Text key={task.code} size="sm" c="dimmed">
              {task.name}: size comes from {sizeParameter(task.paramName)} — choose it under Class values first.
            </Text>
          )
        }
        const entered = sizes[i] !== undefined
        const shaping = shapingSize(size, eligible, task.minimum, task.enforcement)
        return (
          <Text key={task.code} size="sm" c="dimmed">
            {task.name}: {describeGroupSizes(previewGroupSizes(eligible, shaping.size))}
            {shaping.keepsClassMinimum
              ? size === shaping.size
                ? ` — the field is smaller than the advisory minimum (${shaping.size}); drawn with a warning.`
                : ` — ${size} is bigger than the field, so the draw keeps the advisory minimum (${shaping.size}) and records a warning.`
              : entered && task.minimum !== null && size < task.minimum
                ? task.enforcement === 'Should'
                  ? ` — below the advisory minimum (${task.minimum}); drawn with a warning.`
                  : ` — below the ${task.name} minimum (${task.minimum}); the engine will refuse it.`
                : '.'}
          </Text>
        )
      })}
    </Stack>
  )
}
