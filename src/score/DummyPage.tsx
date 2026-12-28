// Record a dummy's flight (fill-open-dummy.md WI-4): the capture form for the
// dummy's flyer, in the dummy's group. The composite is the usual one
// (`open-entry` with `dummyLabel` → `open-flight` → `capture-measurement`,
// law 5). A Drawn dummy's flyer is fixed by the draw; an Open dummy asks the
// Contest Director to name the flyer first, from the field outside the group.
// Offered whenever structurally possible (law 6): the engine's refusals
// (`openEntry.dummyFlownByGroupMember`, `dummyAlreadyFlown`) are shown in
// words when they come.

import { Alert, NativeSelect, Stack, Text } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { useCompetitionRecord, useRecording, useRoster, useTaskRoundLabel } from '../common/queries'
import { drawAccepted, findTaskRound, isClosed, ordinal, taskDefinition, type TaskRoundRef } from '../common/taskRounds'
import { AnchorLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import type { SaveTarget } from './capture'
import { EntryCaptureForm } from './EntryCapture'
import { useEntryView, useOriginalEntry } from './queries'
import { ScoreGate } from './ScoreGate'
import { PageTitle } from '../shell/headings'

export function DummyPage() {
  const params = useParams({
    from: '/competitions/$competitionId/score/$phase/$round/$taskRound/dummy/$groupId/$label',
  })
  const phaseOrdinal = ordinal(params.phase, 0)
  const roundOrdinal = ordinal(params.round, 1)
  const taskRoundOrdinal = ordinal(params.taskRound, 1)
  const at =
    phaseOrdinal === undefined || roundOrdinal === undefined || taskRoundOrdinal === undefined
      ? undefined
      : { competitionId: params.competitionId, phaseOrdinal, roundOrdinal, taskRoundOrdinal }
  usePageTitle(params.label, useTaskRoundLabel(params.competitionId, at))
  return (
    <ScoreGate competitionId={params.competitionId}>
      {at === undefined ? (
        <NotFound what="task-round" />
      ) : (
        <Dummy key={`${params.groupId}.${params.label}`} at={at} groupId={params.groupId} label={params.label} />
      )}
    </ScoreGate>
  )
}

function Dummy({ at, groupId, label }: { at: TaskRoundRef; groupId: string; label: string }) {
  const record = useCompetitionRecord(at.competitionId)
  const roster = useRoster(at.competitionId)
  const recording = useRecording(at)
  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (recording.isError) return <LoadFailed error={recording.error} onRetry={() => void recording.refetch()} />
  if (!record.data || !roster.data || !recording.data) return <PageLoader label="Loading the dummy…" />

  const competition = record.data.competition
  const drawn = findTaskRound(competition, at)
  const group = drawn?.taskRound.groups.find((g) => g.id.value === groupId)
  const slot = group?.dummies?.find((d) => d.label === label)
  const task = drawn ? taskDefinition(competition, drawn.taskRound.taskRef) : undefined
  if (!drawn || !group || !slot || !task) return <NotFound what="dummy" />
  return (
    <DummyLoaded
      at={at}
      drawn={drawn}
      group={group}
      slot={slot}
      task={task}
      competition={competition}
      roster={roster.data}
      recording={recording.data}
    />
  )
}

function DummyLoaded({
  at,
  drawn,
  group,
  slot,
  task,
  competition,
  roster,
  recording,
}: {
  at: TaskRoundRef
  drawn: NonNullable<ReturnType<typeof findTaskRound>>
  group: Schema<'Group'>
  slot: Schema<'DummySlot'>
  task: NonNullable<ReturnType<typeof taskDefinition>>
  competition: Schema<'Competition'>
  roster: Schema<'CompetitionRosterView'>
  recording: Schema<'TaskRoundRecordingView'>
}) {
  const groupId = group.id.value ?? ''
  const [chosen, setChosen] = useState('')
  const [generation, setGeneration] = useState(0)
  const [saved, setSaved] = useState(false)
  const flyerId = slot.flyer?.value ?? chosen
  const members = new Set(group.competitorRefs.map((ref) => ref.value))
  // Anyone in the field outside the group may fly an Open dummy.
  const candidates = roster.entries.filter((e) => !e.withdrawn && !members.has(e.competitorRef.value))
  const flyer = roster.entries.find((e) => e.competitorRef.value === flyerId)

  // The flyer's entry in this group is the dummy's, if one is already open
  // (they are outside the group, so it can be nothing else): resume it.
  const found = useOriginalEntry(at, flyerId, groupId, flyerId !== '')
  const entryId = found.data ?? undefined
  const entryView = useEntryView(entryId, entryId !== undefined)
  const waiting = flyerId !== '' && (found.isPending || (entryId !== undefined && entryView.isPending))

  const label = slot.label
  const gaps = recording.groups.flatMap((g) => g.metricGaps).filter((g) => g.entryRef.value === entryId)
  const refusal =
    entryId !== undefined
      ? undefined
      : flyer?.withdrawn
        ? 'This pilot has withdrawn, so no new entry can be opened for them.'
        : !drawAccepted(competition, at.phaseOrdinal)
          ? "The draw hasn't been accepted yet, so scores can't be entered."
          : isClosed(drawn.taskRound)
            ? 'This task-round has been completed or annulled. An organiser must reopen it before a dummy can be flown.'
            : undefined
  const target: SaveTarget = { ...at, groupId, competitorId: flyerId, dummyLabel: label, entryId }
  const heading = `${label}, Group ${group.ordinal}`

  return (
    <Stack gap="md">
      <Stack gap="2xs">
        <AnchorLink
          to="/competitions/$competitionId/organise/day/$phase/$round/$taskRound"
          params={{
            competitionId: at.competitionId,
            phase: String(at.phaseOrdinal),
            round: String(at.roundOrdinal),
            taskRound: String(at.taskRoundOrdinal),
          }}
          size="sm"
        >
          ← Run the day
        </AnchorLink>
        <PageTitle>{heading}</PageTitle>
        <Text size="sm" c="dimmed">
          {slot.flyer
            ? `${flyer?.name ?? 'The drawn pilot'} flies this dummy. It never scores for them.`
            : 'A pilot from outside the group flies this dummy. It never scores for them.'}
        </Text>
      </Stack>

      {saved && (
        <Alert color="green" role="status" title="Saved">
          SoarScore has it. The dummy leaves the list once it is scored.
        </Alert>
      )}

      {!slot.flyer && (
        <NativeSelect
          label="Who flew it"
          value={chosen}
          onChange={(event) => {
            setChosen(event.currentTarget.value)
            setSaved(false)
          }}
          data={[
            { value: '', label: 'Choose a pilot…' },
            ...candidates.map((e) => ({ value: e.competitorRef.value ?? '', label: e.name })),
          ]}
        />
      )}

      {flyerId === '' ? null : found.isError ? (
        <LoadFailed error={found.error} onRetry={() => void found.refetch()} />
      ) : waiting ? (
        <PageLoader label="Loading the entry…" />
      ) : refusal ? (
        <Alert color="gray" role="group" title="Scores can't be entered here">
          {refusal}
        </Alert>
      ) : (
        <EntryCaptureForm
          key={`${flyerId}.${generation}`}
          target={target}
          task={task}
          instruments={competition.declaredInstruments?.instruments ?? []}
          entered={entryId !== undefined}
          gaps={gaps}
          knownSequences={entryView.data?.flights.map((f) => f.sequence) ?? []}
          entryView={entryView.data}
          onSaved={() => {
            setSaved(true)
            setGeneration((g) => g + 1)
          }}
        />
      )}
    </Stack>
  )
}
