// The Contest Director's conduct ruling: a penalty the class doesn't list
// (discretionary-penalties.md WI-2). One command, `record-discretionary-penalty`
// (law 5). The CD chooses the effect and, for points, the amount; the engine
// applies it and shows the standings (law 3). Which effect needs a task-round,
// and whether the amount is allowed, are the engine's refusals, not ours.

import { Button, Group, NativeSelect, NumberInput, Textarea } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure } from '../common/explainCommand'
import { DISCRETIONARY_EFFECTS } from '../common/penalties'
import { drawnTaskRounds, taskRoundLabel, type DrawnTaskRound } from '../common/taskRounds'
import { InlineConfirm } from '../shell/InlineConfirm'
import { useRecordedBy } from '../shell/RecordedBy'
import { useRecordDiscretionaryPenalty } from './queries'

type Competition = Schema<'Competition'>
type Roster = Schema<'CompetitionRosterView'>

export function DiscretionaryPenaltyForm({
  competitionId,
  competition,
  roster,
  personName,
}: {
  competitionId: string
  competition: Competition
  roster: Roster
  personName: string | null
}) {
  const [open, setOpen] = useState(false)
  const [competitorId, setCompetitorId] = useState('')
  const [effect, setEffect] = useState<Schema<'PenaltyEffect'>>('DeductPoints')
  const [points, setPoints] = useState<number | string>('')
  const [taskRound, setTaskRound] = useState('')
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const recordedBy = useRecordedBy(personName)
  const record = useRecordDiscretionaryPenalty(competitionId)

  if (!open) {
    return (
      <Group>
        <Button
          size="xs"
          variant="light"
          color="red"
          onClick={() => {
            record.reset()
            setMissing(null)
            setOpen(true)
          }}
        >
          Record a conduct ruling…
        </Button>
      </Group>
    )
  }

  const drawn = drawnTaskRounds(competition)
  const keyOf = (d: DrawnTaskRound) => `${d.ref.phaseOrdinal}.${d.ref.roundOrdinal}.${d.ref.taskRoundOrdinal}`
  const chosenTaskRound = drawn.find((d) => keyOf(d) === taskRound)
  const deducting = effect === 'DeductPoints'

  const confirm = () => {
    if (!competitorId) return setMissing('Choose the pilot the ruling is against.')
    if (deducting && (points === '' || typeof points !== 'number')) return setMissing('Say how many points to deduct.')
    if (!reason.trim()) return setMissing('Say why. The reason is kept with the ruling.')
    if (!recordedBy.by) return setMissing('Give your name so the record shows who did this.')
    setMissing(null)
    record.mutate(
      {
        competitorRef: { value: competitorId },
        taskRound: chosenTaskRound
          ? {
              phaseOrdinal: chosenTaskRound.ref.phaseOrdinal,
              roundOrdinal: chosenTaskRound.ref.roundOrdinal,
              taskRoundOrdinal: chosenTaskRound.ref.taskRoundOrdinal,
            }
          : null,
        effect: deducting ? { effect, points: points as number } : { effect },
        reason: reason.trim(),
        by: recordedBy.by,
      },
      {
        onSuccess: () => {
          setOpen(false)
          setCompetitorId('')
          setPoints('')
          setTaskRound('')
          setReason('')
        },
      },
    )
  }

  return (
    <InlineConfirm
      title="Record a conduct ruling"
      color="red"
      errors={[missing, record.isError && explainCommandFailure(record.error)]}
      confirm={{ label: 'Record ruling', color: 'red' }}
      pending={record.isPending}
      onConfirm={confirm}
      onCancel={() => setOpen(false)}
    >
      <NativeSelect
        label="Pilot"
        value={competitorId}
        onChange={(event) => setCompetitorId(event.currentTarget.value)}
        data={[
          { value: '', label: 'Choose a pilot' },
          ...roster.entries.map((entry) => ({ value: entry.competitorRef.value ?? '', label: entry.name })),
        ]}
        maw={320}
      />
      <NativeSelect
        label="What it costs"
        value={effect}
        onChange={(event) => setEffect(event.currentTarget.value as Schema<'PenaltyEffect'>)}
        data={DISCRETIONARY_EFFECTS}
        maw={320}
      />
      {deducting && (
        <NumberInput
          label="Points to deduct"
          value={points}
          onChange={setPoints}
          min={0}
          allowNegative={false}
          hideControls
          maw={320}
        />
      )}
      <NativeSelect
        label="Task-round"
        description="Optional. Zeroing a task or round needs one."
        value={taskRound}
        onChange={(event) => setTaskRound(event.currentTarget.value)}
        data={[
          { value: '', label: 'None' },
          ...drawn.map((d) => ({ value: keyOf(d), label: taskRoundLabel(competition, d) })),
        ]}
        maw={320}
      />
      <Textarea
        label="Reason"
        description="In your own words. Results and the event history show it."
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        autosize
        minRows={2}
      />
      {recordedBy.field}
    </InlineConfirm>
  )
}
