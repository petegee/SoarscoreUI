// One pilot in one task-round: the form, the engine's result, and
// corrections (kanban/in-progress/score-capture.md WI-5 to WI-9). Capture is
// offered whenever it is structurally possible (law 6): a closed task-round
// or a withdrawn pilot refuses only a new entry, so a pilot already entered
// can still have values added and corrected.

import { Alert, Badge, Divider, Group, Stack, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCallback, useState } from 'react'
import type { Schema } from '../api/client'
import { useCompetitionRecord, useRoster } from '../organise/queries'
import { usePerson } from '../session/person'
import { AnchorLink, ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { AmendForm } from './AmendForm'
import {
  drawAccepted,
  ordinal,
  emptyJournal,
  findTaskRound,
  groupOf,
  initialFlightCount,
  isClosed,
  measuredToTyped,
  rowKey,
  taskDefinition,
  taskRoundLabel,
  type FlightRow,
  type MeasuredValue,
  type SaveTarget,
  type TaskDefinition,
  type TaskRoundRef,
} from './capture'
import { CaptureForm } from './CaptureForm'
import { clearDraft, draftKey, type Draft } from './draft'
import { EntryResult } from './EntryResult'
import { useEntryView, useGroupResult, useOriginalEntry, useRecording } from './queries'
import { RecordedValues } from './RecordedValues'
import { ScoreGate } from './ScoreGate'
import { gapsOf, nextNotRecorded, pilotStatus, statusLabel } from './status'
import { useDraft } from './useDraft'

type Recording = Schema<'TaskRoundRecordingView'>

export function PilotPage() {
  const params = useParams({ from: '/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId' })
  const phaseOrdinal = ordinal(params.phase, 0)
  const roundOrdinal = ordinal(params.round, 1)
  const taskRoundOrdinal = ordinal(params.taskRound, 1)
  return (
    <ScoreGate competitionId={params.competitionId}>
      {phaseOrdinal === undefined || roundOrdinal === undefined || taskRoundOrdinal === undefined ? (
        <NotFound what="task-round" />
      ) : (
        <Pilot
          // A different pilot is a different form, from a fresh draft.
          key={`${phaseOrdinal}.${roundOrdinal}.${taskRoundOrdinal}.${params.competitorId}`}
          at={{ competitionId: params.competitionId, phaseOrdinal, roundOrdinal, taskRoundOrdinal }}
          competitorId={params.competitorId}
        />
      )}
    </ScoreGate>
  )
}

function Pilot({ at, competitorId }: { at: TaskRoundRef; competitorId: string }) {
  const record = useCompetitionRecord(at.competitionId)
  const roster = useRoster(at.competitionId)
  const recording = useRecording(at)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (recording.isError) return <LoadFailed error={recording.error} onRetry={() => void recording.refetch()} />
  if (record.isPending || roster.isPending || recording.isPending) return <PageLoader label="Loading the pilot…" />

  const { competition } = record.data
  const drawn = findTaskRound(competition, at)
  const task = drawn && taskDefinition(competition, drawn.taskRound.taskRef)
  const group = drawn && groupOf(drawn.taskRound, competitorId)
  const pilot = roster.data.entries.find((entry) => entry.competitorRef.value === competitorId)
  if (!drawn || !task || !group || !pilot) return <NotFound what="pilot" />

  return (
    <PilotLoaded
      at={at}
      competitorId={competitorId}
      label={taskRoundLabel(competition, drawn)}
      closed={isClosed(drawn.taskRound)}
      accepted={drawAccepted(competition, at.phaseOrdinal)}
      task={task}
      group={group}
      pilot={pilot}
      recording={recording.data}
    />
  )
}

function PilotLoaded({
  at,
  competitorId,
  label,
  closed,
  accepted,
  task,
  group,
  pilot,
  recording,
}: {
  at: TaskRoundRef
  competitorId: string
  label: string
  closed: boolean
  accepted: boolean
  task: TaskDefinition
  group: Schema<'Group'>
  pilot: Schema<'CompetitionRosterEntry'>
  recording: Recording
}) {
  const status = pilotStatus(recording, competitorId)
  const gaps = gapsOf(recording, competitorId)
  // The recording view names the entry when it has gaps; otherwise ask /entries.
  const entryFromGaps = gaps.length === 1 ? gaps[0].entryRef.value : undefined
  const mayHaveEntry = status.kind !== 'notRecorded'
  const entry = useOriginalEntry(at, competitorId, mayHaveEntry && !entryFromGaps)
  const entryId = entryFromGaps ?? (mayHaveEntry ? (entry.data ?? undefined) : undefined)
  const entryView = useEntryView(entryId, entryId !== undefined)
  const result = useGroupResult(at, group.id.value ?? '', entryId !== undefined)
  const [generation, setGeneration] = useState(0)
  const [saved, setSaved] = useState(false)

  const spot = recording.groups
    .flatMap((g) => g.spots)
    .find((s) => s.competitorRef.value === competitorId)?.spot
  const { text, color } = statusLabel(status)
  const taskRoundParams = {
    competitionId: at.competitionId,
    phase: String(at.phaseOrdinal),
    round: String(at.roundOrdinal),
    taskRound: String(at.taskRoundOrdinal),
  }
  const next = nextNotRecorded(recording, competitorId)

  const header = (
    <Stack gap={4}>
      <AnchorLink to="/competitions/$competitionId/score/$phase/$round/$taskRound" params={taskRoundParams} size="sm">
        ← {label}
      </AnchorLink>
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Title order={2} size="h3">
          #{pilot.competitorNumber} {pilot.name}
        </Title>
        <Badge color={color} variant="light" style={{ flexShrink: 0 }}>
          {text}
        </Badge>
      </Group>
      <Text size="sm" c="dimmed">
        Group {group.ordinal}
        {spot !== undefined && ` · spot ${spot}`}
      </Text>
    </Stack>
  )

  // The form stays mounted while the entry is looked up: a save already knows
  // how to find it (`openEntry.alreadyOpen`), and unmounting mid-save would lose
  // its outcome.
  const ambiguous = mayHaveEntry && !entryFromGaps && entry.isSuccess && entry.data === null && status.kind !== 'notExpected'
  const refusal = entryId
    ? undefined
    : ambiguous
      ? "SoarScore holds more than one entry for this pilot here, and can't say which is live. Ask an organiser to look at it."
      : pilot.withdrawn
        ? 'This pilot has withdrawn, so no new entry can be opened for them.'
        : !accepted
          ? "The draw hasn't been accepted yet, so scores can't be entered."
          : closed && status.kind === 'notRecorded'
            ? 'This task-round has been completed or annulled. An organiser must reopen it before this pilot can be entered.'
            : undefined

  const target: SaveTarget = { ...at, groupId: group.id.value ?? '', competitorId, entryId }
  // Flight numbers already used come from the entry itself; the gap and
  // result views only fill in while it loads.
  const knownSequences = entryView.data
    ? entryView.data.flights.map((f) => f.sequence)
    : [
        ...gaps.flatMap((g) => g.flights.map((f) => f.sequence)),
        ...(result.data ?? []).flatMap((g) =>
          g.results.filter((r) => r.competitorRef.value === competitorId).flatMap((r) => r.flights.map((f) => f.sequence)),
        ),
      ]

  return (
    <Stack gap="md">
      {header}

      {saved && (
        <Alert color="green" role="group" title="Saved">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">SoarScore has it. Its result is below.</Text>
            {next ? (
              <ButtonLink
                size="xs"
                to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
                params={{ ...taskRoundParams, competitorId: next }}
              >
                Next pilot not recorded
              </ButtonLink>
            ) : (
              <ButtonLink
                size="xs"
                variant="light"
                to="/competitions/$competitionId/score/$phase/$round/$taskRound"
                params={taskRoundParams}
              >
                Back to the round
              </ButtonLink>
            )}
          </Stack>
        </Alert>
      )}

      {entry.isError && <LoadFailed error={entry.error} onRetry={() => void entry.refetch()} />}
      {entryId && <EntryResult at={at} groupId={target.groupId} competitorId={competitorId} />}

      {refusal ? (
        <Alert color="gray" role="group" title="Scores can't be entered here">
          {refusal}
        </Alert>
      ) : (
        <PilotWork
          key={generation}
          target={target}
          task={task}
          entered={mayHaveEntry}
          gaps={gaps}
          knownSequences={knownSequences}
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

/** The form and corrections, sharing one draft. Remounted after each save, from fresh reads. */
function PilotWork({
  target,
  task,
  entered,
  gaps,
  knownSequences,
  entryView,
  onSaved,
}: {
  target: SaveTarget
  task: TaskDefinition
  /** Whether the engine already holds an entry for the pilot. */
  entered: boolean
  gaps: Schema<'EntryGapsView'>[]
  knownSequences: number[]
  entryView: Schema<'EntryView'> | undefined
  onSaved: () => void
}) {
  const person = usePerson()
  // Read once, when the draft is made: the form is remounted after each save.
  const initial = useCallback((): Draft => ({ rows: initialRows(task, entered, gaps), journal: emptyJournal() }), [task, entered, gaps])
  const { draft, restored, update, discard } = useDraft(draftKey(target, target.competitorId), initial)

  const correctRecorded = (sequence: number, metric: string, current: MeasuredValue) =>
    update((d) => ({
      ...d,
      amend: { sequence: String(sequence), metric, value: measuredToTyped(current), reason: '', by: '' },
    }))

  return (
    <Stack gap="lg">
      {entryView && <RecordedValues entry={entryView} task={task} onCorrect={correctRecorded} />}
      <CaptureForm
        task={task}
        target={target}
        draft={draft}
        restored={restored}
        update={update}
        discard={discard}
        knownSequences={knownSequences}
        onSaved={() => {
          clearDraft(draftKey(target, target.competitorId))
          onSaved()
        }}
        onCorrect={(already, typed) =>
          update((d) => ({
            ...d,
            amend: { sequence: String(already.sequence), metric: already.metric, value: typed, reason: '', by: '' },
          }))
        }
      />
      {target.entryId && (
        <>
          <Divider />
          <AmendForm
            task={task}
            target={target}
            entryId={target.entryId}
            draft={draft}
            update={update}
            personName={person.name}
          />
        </>
      )}
    </Stack>
  )
}

/**
 * The rows a form starts with. A new entry gets the task's usual number of
 * flights, numbered from 1 and editable. An entry already open gets its
 * flights that miss a value, showing only what is missing.
 */
function initialRows(task: TaskDefinition, entered: boolean, gaps: Schema<'EntryGapsView'>[]): FlightRow[] {
  const all = task.metrics.map((m) => m.name)
  if (entered) {
    return gaps
      .flatMap((g) => g.flights)
      .map((flight) => ({
        key: rowKey(),
        sequence: String(flight.sequence),
        existing: true,
        metrics: all.filter((name) => flight.missingMetrics.includes(name)),
        values: {},
      }))
  }
  return Array.from({ length: initialFlightCount(task) }, (_, i) => ({
    key: rowKey(),
    sequence: String(i + 1),
    existing: false,
    metrics: all,
    values: {},
  }))
}
