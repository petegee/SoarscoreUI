// Settling the ties the engine says are waiting (organiser-day-board.md
// WI-6): for each pending tie, the organiser records how it came out, as
// places within the tie, with a reason. One command per tie, carrying the
// directive the engine named for it (law 4); the standings re-read shows the
// result (law 7). Organisers only.

import { Button, Group, NativeSelect, Stack, Text, Textarea } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { explainCommandFailure } from '../common/explainCommand'
import { ordinalsTo } from '../common/taskRounds'
import { InlineConfirm } from '../shell/InlineConfirm'
import { useRecordedBy } from '../shell/RecordedBy'
import { useRecordTieBreakOutcome } from './queries'
import { pilotName, settledBy } from '../common/standings'
import { SectionTitle } from '../shell/headings'

type PendingTie = Schema<'PendingTieBreakView'>
type RosterEntry = Schema<'CompetitionRosterEntry'>

export function TieBreakOutcomes({
  competitionId,
  ties,
  roster,
  personName,
}: {
  competitionId: string
  ties: readonly PendingTie[]
  roster: readonly RosterEntry[]
  personName: string | null
}) {
  if (ties.length === 0) return null
  return (
    <Stack gap="xs" component="section" aria-labelledby="ties-to-settle">
      <SectionTitle id="ties-to-settle">Ties to settle</SectionTitle>
      {ties.map((tie) => (
        <Tie
          key={`${tie.phaseOrdinal}.${tie.sharedPlace}`}
          competitionId={competitionId}
          tie={tie}
          roster={roster}
          personName={personName}
        />
      ))}
    </Stack>
  )
}

function Tie({
  competitionId,
  tie,
  roster,
  personName,
}: {
  competitionId: string
  tie: PendingTie
  roster: readonly RosterEntry[]
  personName: string | null
}) {
  const [open, setOpen] = useState(false)
  const [places, setPlaces] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState<string | null>(null)
  const recordedBy = useRecordedBy(personName)
  const record = useRecordTieBreakOutcome(competitionId)
  const nameOf = (ref: Schema<'CompetitorId'>) =>
    pilotName(roster.find((entry) => entry.competitorRef.value === ref.value))
  const names = tie.competitorRefs.map(nameOf).join(', ')
  const summary = `Tie for =${tie.sharedPlace}: ${names}, to be settled by ${settledBy(tie.directive)}.`

  if (!open) {
    return (
      <Group justify="space-between" gap="xs" wrap="wrap">
        <Text size="sm">{summary}</Text>
        <Button
          size="xs"
          variant="light"
          onClick={() => {
            record.reset()
            setMissing(null)
            setOpen(true)
          }}
          aria-label={`Record the outcome of the tie for =${tie.sharedPlace}`}
        >
          Record outcome…
        </Button>
      </Group>
    )
  }

  const choices = ordinalsTo(tie.competitorRefs.length)
  const placeOf = (ref: Schema<'CompetitorId'>) => places[ref.value ?? ''] ?? ''

  const confirm = () => {
    if (tie.competitorRefs.some((ref) => !placeOf(ref))) return setMissing('Give each pilot a place.')
    if (!reason.trim()) return setMissing('Say why. The reason is kept as the ruling.')
    if (!recordedBy.by) return setMissing('Give your name so the record shows who did this.')
    setMissing(null)
    record.mutate(
      {
        phaseOrdinal: tie.phaseOrdinal,
        directive: tie.directive,
        placings: tie.competitorRefs.map((ref) => ({ competitorRef: ref, placeInGroup: Number(placeOf(ref)) })),
        reason: reason.trim(),
        by: recordedBy.by,
      },
      { onSuccess: () => setOpen(false) },
    )
  }

  return (
    <InlineConfirm
      title={`Settle the tie for =${tie.sharedPlace}`}
      errors={[missing, record.isError && explainCommandFailure(record.error)]}
      confirm={{ label: 'Record outcome' }}
      pending={record.isPending}
      onConfirm={confirm}
      onCancel={() => setOpen(false)}
    >
      <Text size="sm">
        {`Settled by ${settledBy(tie.directive)}. Give each pilot their place within the tie, 1 first. Pilots still level share a place.`}
      </Text>
      {tie.competitorRefs.map((ref) => (
        <NativeSelect
          key={ref.value}
          label={nameOf(ref)}
          value={placeOf(ref)}
          onChange={(event) => {
            const value = event.currentTarget.value
            setPlaces((current) => ({ ...current, [ref.value ?? '']: value }))
          }}
          data={[{ value: '', label: 'Choose a place' }, ...choices]}
          maw={240}
        />
      ))}
      <Textarea
        label="Reason"
        description="Kept with the ruling"
        value={reason}
        onChange={(event) => setReason(event.currentTarget.value)}
        autosize
        minRows={2}
      />
      {recordedBy.field}
    </InlineConfirm>
  )
}
