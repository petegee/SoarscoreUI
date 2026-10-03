// Making the draw (kanban/in-progress/draw-review.md WI-3). The class decides
// whether a task is chosen for each round; the engine decides the groups.
// One Draw sends one /draw-phase (law 5).

import { Alert, Button, NativeSelect, NumberInput, Stack, Text } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { drawShape } from './draw'
import { explainCommandFailure } from './explainCommand'
import { useDrawPhase } from './queries'

export function MakeDrawForm({
  competitionId,
  competition,
}: {
  competitionId: string
  competition: Schema<'Competition'>
}) {
  const shape = drawShape(competition)
  const [rounds, setRounds] = useState<number | ''>('')
  const [taskRefs, setTaskRefs] = useState<string[]>([])
  const draw = useDrawPhase(competitionId)

  if (!shape) {
    return <Text c="dimmed">This competition's class has no further phase to draw.</Text>
  }

  const eligible = (competition.competitors ?? []).filter((c) => !c.withdrawnAt).length
  const roundCount = typeof rounds === 'number' && rounds >= 1 ? Math.floor(rounds) : 0
  const chosen = Array.from({ length: roundCount }, (_, i) => taskRefs[i] ?? '')
  const ready = roundCount > 0 && (!shape.chooseTasks || chosen.every((code) => code !== ''))
  const options = [
    { value: '', label: 'Choose a task' },
    ...shape.tasks.map((task) => ({ value: task.code, label: task.name })),
  ]

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!ready) return
        draw.mutate({ rounds: roundCount, taskRefs: shape.chooseTasks ? chosen : undefined })
      }}
    >
      <Stack gap="md">
        <Text size="sm">
          SoarScore groups the {eligible} entered {eligible === 1 ? 'competitor' : 'competitors'} so that
          every pair meets as evenly as it can. You review the draw before accepting it.
        </Text>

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
