// Making the draw (kanban/in-progress/draw-review.md WI-3). The class decides
// whether a task is chosen for each round and the minimum group size; the
// organiser may ask for larger groups (or, where the class scores
// individually, opt into smaller ones). One Draw sends one /draw-phase (law 5).

import { Alert, Button, Checkbox, NativeSelect, NumberInput, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { describeGroupSizes, drawShape, groupSizeInfo, previewGroupSizes, suggestEvenSize } from './draw'
import { explainCommandFailure } from './explainCommand'
import { unboundBeforeFlyingParameters, unboundSetupParameters } from './parameters'
import { useDrawPhase } from './queries'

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
  const [splitField, setSplitField] = useState(false)
  const draw = useDrawPhase(competitionId)

  if (!shape) {
    return <Text c="dimmed">This competition's class has no further phase to draw.</Text>
  }

  if (shape.unsupported !== null) {
    return (
      <Alert color="yellow" title="The draw doesn't support this phase yet" role="group">
        <Text size="sm">
          {shape.unsupported === 'multiTask'
            ? `Every round flies ${shape.tasksPerRound} tasks (${shape.tasks.map((task) => task.name).join(', ')}), which the draw doesn't support yet. The engine refuses this phase with drawPhase.unsupportedRoundComposition.`
            : 'This phase declares more than one task for a fixed sequence, and the draw has no rule for choosing within it.'}
        </Text>
      </Alert>
    )
  }

  const eligible = (competition.competitors ?? []).filter((c) => !c.withdrawnAt).length
  const roundCount = typeof rounds === 'number' && rounds >= 1 ? Math.floor(rounds) : 0
  const chosen = Array.from({ length: roundCount }, (_, i) => taskRefs[i] ?? '')
  // A cleared size omits the knob: the draw falls back to previous behaviour —
  // except an opted-in split, which needs a size to mean anything.
  // Anything typed must be an integer of at least 2 (law 5: one Draw, one command).
  const sizeRelevant = group !== undefined && (!group.individualScoring || splitField)
  const blankOk = group !== undefined && !group.individualScoring
  const groupSizeOk =
    !sizeRelevant ||
    (groupSize === '' ? blankOk : typeof groupSize === 'number' && Number.isInteger(groupSize) && groupSize >= 2)
  const sizedDraw = sizeRelevant && typeof groupSize === 'number' && groupSizeOk
  const ready =
    roundCount > 0 &&
    groupSizeOk &&
    setupMissing.length === 0 &&
    (!shape.chooseTasks || chosen.every((code) => code !== ''))
  const targetGroupSize = sizedDraw && typeof groupSize === 'number' ? groupSize : undefined
  // A SHALL minimum the organiser must not go below; anything softer (or an
  // operational split) may suggest down to pairs. Unknown (an unbound
  // parameter) offers no suggestion: anything lower may be refused.
  const minAllowed =
    !group || group.individualScoring || group.enforcement === 'Should' ? 2 : (group.minimum ?? Number.MAX_SAFE_INTEGER)
  const options = [
    { value: '', label: 'Choose a task' },
    ...shape.tasks.map((task) => ({ value: task.code, label: task.name })),
  ]

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!ready) return
        draw.mutate({ rounds: roundCount, taskRefs: shape.chooseTasks ? chosen : undefined, targetGroupSize })
      }}
    >
      <Stack gap="md">
        <Text size="sm">
          SoarScore groups the {eligible} entered {eligible === 1 ? 'competitor' : 'competitors'} so that
          every pair meets as evenly as it can. You review the draw before accepting it.
        </Text>

        {setupMissing.length > 0 && (
          <Alert color="yellow" title="Values still needed" role="group">
            <Text size="sm">
              Choose {setupMissing.map((p) => p.name).join(', ')} under Class values first: the draw can't go
              ahead until every setup value has one.
            </Text>
          </Alert>
        )}
        {flyingMissing.length > 0 && (
          <Text size="sm" c="dimmed">
            {flyingMissing.map((p) => p.name).join(', ')} can be chosen after the draw, but scoring and results
            wait until {flyingMissing.length === 1 ? 'it is' : 'they are'} bound.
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
          shape.tasks.length === 1 && (
            <Text size="sm" c="dimmed">
              Every round flies {shape.tasks[0].name}.
            </Text>
          )
        )}

        {group && !group.individualScoring && (
          <Stack gap="xs">
            <NumberInput
              label="Group size"
              description={
                group.minimum !== null
                  ? group.enforcement === 'Should'
                    ? `Class advisory minimum ${group.minimum} — a smaller size still draws, with a recorded warning.`
                    : `Class minimum ${group.minimum}.`
                  : `The class takes its size from ${group.paramName ?? 'a value'} — choose it under Class values first.`
              }
              min={2}
              allowDecimal={false}
              allowNegative={false}
              inputMode="numeric"
              value={groupSize}
              onChange={(value) => setGroupSize(typeof value === 'number' ? value : '')}
              w={160}
            />
            {targetGroupSize !== undefined ? (
              <ShapePreview eligible={eligible} target={targetGroupSize} minAllowed={minAllowed} />
            ) : (
              group.minimum !== null && (
                <Text size="sm" c="dimmed">
                  Blank draws from the class minimum.
                </Text>
              )
            )}
          </Stack>
        )}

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
                />
                {targetGroupSize !== undefined && (
                  <ShapePreview eligible={eligible} target={targetGroupSize} minAllowed={minAllowed} />
                )}
              </>
            )}
          </Stack>
        )}

        {draw.isError && (
          <Alert color="red" role="alert">
            {explainCommandFailure(draw.error)}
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
 * What a size draws from the eligible field, plus the nearest smaller size
 * that lands no group bigger than the requested one — where one exists. The
 * size is a shaping target, not a cap, so the uneven case names its
 * alternative instead of surprising after the draw.
 */
function ShapePreview({
  eligible,
  target,
  minAllowed,
}: {
  eligible: number
  target: number
  minAllowed: number
}) {
  const suggestion = suggestEvenSize(eligible, target, minAllowed)
  return (
    <>
      <Text size="sm" c="dimmed" role="status">
        {describeGroupSizes(previewGroupSizes(eligible, target))} from {eligible}{' '}
        {eligible === 1 ? 'competitor' : 'competitors'}.
      </Text>
      {suggestion !== null && (
        <Text size="sm" c="dimmed">
          {suggestion} would give {describeGroupSizes(previewGroupSizes(eligible, suggestion))}.
        </Text>
      )}
    </>
  )
}
