// One pilot in one task-round: the form, the engine's result, and
// corrections (score-capture.md WI-5 to WI-9). Capture is
// offered whenever it is structurally possible (law 6): a closed task-round
// or a withdrawn pilot refuses only a new entry, so a pilot already entered
// can still have values added and corrected. Organisers also get the rulings
// on the pilot's entries here (organiser-day-board.md WI-3).

import { Alert, Badge, Button, Divider, Group, Stack, Text, Title } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useCallback, useState } from 'react'
import type { Schema } from '../api/client'
import { useCompetitionRecord, useRoster, useRecording, useTaskRoundLabel } from '../common/queries'
import { usePerson } from '../session/person'
import { competitorEntry, isLiveCompetitor, isOrganiser } from '../shell/access'
import { AnchorLink, ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { AmendForm } from './AmendForm'
import {
  drawAccepted,
  ordinal,
  findTaskRound,
  groupOf,
  isClosed,
  nextOwnTaskRound,
  prevOwnTaskRound,
  taskDefinition,
  taskDisplayName,
  taskRoundLabel,
  type DrawnTaskRound,
  type TaskDefinition,
  type TaskRoundRef,
} from '../common/taskRounds'
import { emptyJournal, type SaveTarget } from './capture'
import { initialFlightCount, measuredToTyped, rowKey, type FlightRow } from './typed'
import type { MeasuredValue } from '../common/metricDisplay'
import { CaptureForm } from './CaptureForm'
import { draftOwner } from '../drafts/store'
import { clearDraft, draftKey, type Draft } from './draft'
import { EntryResult } from './EntryResult'
import { EntryRulings } from './EntryRulings'
import { useEntryView, useGroupResult, useOriginalEntry, useTaskRoundEntries } from './queries'
import { RecordedValues } from './RecordedValues'
import { ScoreGate } from './ScoreGate'
import { captureRefusal, gapsOf, nextNotRecorded, pilotStatus, statusLabel } from './status'
import { useDraft } from './useDraft'

type Recording = Schema<'TaskRoundRecordingView'>

export function PilotPage() {
  const params = useParams({ from: '/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId' })
  const phaseOrdinal = ordinal(params.phase, 0)
  const roundOrdinal = ordinal(params.round, 1)
  const taskRoundOrdinal = ordinal(params.taskRound, 1)
  const at =
    phaseOrdinal === undefined || roundOrdinal === undefined || taskRoundOrdinal === undefined
      ? undefined
      : { competitionId: params.competitionId, phaseOrdinal, roundOrdinal, taskRoundOrdinal }
  const pilotName = useRoster(params.competitionId).data?.entries.find(
    (entry) => entry.competitorRef.value === params.competitorId,
  )?.name
  usePageTitle(pilotName, useTaskRoundLabel(params.competitionId, at))
  return (
    <ScoreGate competitionId={params.competitionId}>
      {at === undefined ? (
        <NotFound what="task-round" />
      ) : (
        <Pilot
          // A different pilot is a different form, from a fresh draft.
          key={`${phaseOrdinal}.${roundOrdinal}.${taskRoundOrdinal}.${params.competitorId}`}
          at={at}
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
  const found = findPilot(competition, roster.data, at, competitorId)
  if (!found) return <NotFound what="pilot" />

  return (
    <PilotLoaded
      at={at}
      competitorId={competitorId}
      competition={competition}
      found={found}
      recording={recording.data}
    />
  )
}

/** The pilot's place in the task-round: its draw, task and group, and their roster entry. */
interface FoundPilot {
  drawn: DrawnTaskRound
  task: TaskDefinition
  group: Schema<'Group'>
  pilot: Schema<'CompetitionRosterEntry'>
}

function findPilot(
  competition: Schema<'Competition'>,
  roster: Schema<'CompetitionRosterView'>,
  at: TaskRoundRef,
  competitorId: string,
): FoundPilot | undefined {
  const drawn = findTaskRound(competition, at)
  const task = drawn && taskDefinition(competition, drawn.taskRound.taskRef)
  const group = drawn && groupOf(drawn.taskRound, competitorId)
  const pilot = roster.entries.find((entry) => entry.competitorRef.value === competitorId)
  return drawn && task && group && pilot ? { drawn, task, group, pilot } : undefined
}

function PilotLoaded({
  at,
  competitorId,
  competition,
  found: { drawn, task, group, pilot },
  recording,
}: {
  at: TaskRoundRef
  competitorId: string
  competition: Schema<'Competition'>
  found: FoundPilot
  recording: Recording
}) {
  const person = usePerson()
  const label = taskRoundLabel(competition, drawn)
  const instruments = competition.declaredInstruments?.instruments ?? []
  const status = pilotStatus(recording, competitorId)
  const gaps = gapsOf(recording, competitorId)
  // The recording view names the entry when it has gaps; otherwise ask /entries.
  const entryFromGaps = gaps.length === 1 ? gaps[0]?.entryRef.value : undefined
  const mayHaveEntry = status.kind !== 'notRecorded'
  const entry = useOriginalEntry(at, competitorId, mayHaveEntry && !entryFromGaps)
  const entryId = entryFromGaps ?? (mayHaveEntry ? (entry.data ?? undefined) : undefined)
  const entryView = useEntryView(entryId, entryId !== undefined)
  const result = useGroupResult(at, group.id.value ?? '', entryId !== undefined)
  // Every live reflight entry the pilot has here, each with its own form (reflights.md WI-4).
  const entries = useTaskRoundEntries(at)
  const reflights = (entries.data ?? []).filter(
    (e) => e.competitorRef.value === competitorId && e.role !== 'Original' && !e.annulment,
  )
  const [generation, setGeneration] = useState(0)
  const [saved, setSaved] = useState(false)

  const spot = recording.groups.flatMap((g) => g.spots).find((s) => s.competitorRef.value === competitorId)?.spot
  const { text, color } = statusLabel(status)
  const taskRoundParams = {
    competitionId: at.competitionId,
    phase: String(at.phaseOrdinal),
    round: String(at.roundOrdinal),
    taskRound: String(at.taskRoundOrdinal),
  }
  // Own-entry policy: a pilot uses only their own page (organisers keep the
  // whole round), and afterwards goes to their own next group — never the
  // round's next unrecorded pilot, who is someone else's entry.
  const selfEntry = competition.capturePolicy?.mode === 'OwnEntryOnly' && !isOrganiser(person)
  const liveOwnId = isLiveCompetitor(person, competition) ? competitorEntry(person, competition)?.id.value : undefined
  const isOwn = !selfEntry || liveOwnId === competitorId
  const next = selfEntry ? undefined : nextNotRecorded(recording, competitorId)
  const nextOwn = selfEntry ? nextOwnTaskRound(competition, at, competitorId) : undefined
  const prevOwn = selfEntry ? prevOwnTaskRound(competition, at, competitorId) : undefined
  // Persistent stepping between the pilot's own groups, so they never have
  // to go back to the round list to reach the previous or next one.
  const ownNav = selfEntry && isOwn && (prevOwn || nextOwn) && (
    <OwnGroupNav at={at} competitorId={competitorId} prev={prevOwn} next={nextOwn} />
  )

  const header = (
    <Stack gap={4}>
      {selfEntry && isOwn ? (
        <AnchorLink to="/competitions/$competitionId/score" params={{ competitionId: at.competitionId }} size="sm">
          ← All rounds
        </AnchorLink>
      ) : (
        <AnchorLink to="/competitions/$competitionId/score/$phase/$round/$taskRound" params={taskRoundParams} size="sm">
          ← {label}
        </AnchorLink>
      )}
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Title order={2} size="h3">
          {pilot.name}
        </Title>
        <Badge color={color} variant="light" style={{ flexShrink: 0 }}>
          {text}
        </Badge>
      </Group>
      <Text size="sm" c="dimmed">
        Round {at.roundOrdinal}, Group {group.ordinal}, {taskDisplayName(task)}
        {spot !== undefined && ` · Spot ${spot}`}
      </Text>
    </Stack>
  )

  // The form stays mounted while the entry is looked up: a save already knows
  // how to find it (`openEntry.alreadyOpen`), and unmounting mid-save would lose
  // its outcome.
  const refusal = captureRefusal({
    hasEntry: entryId !== undefined,
    ambiguous:
      mayHaveEntry && !entryFromGaps && entry.isSuccess && entry.data === null && status.kind !== 'notExpected',
    withdrawn: pilot.withdrawn,
    drawAccepted: drawAccepted(competition, at.phaseOrdinal),
    closed: isClosed(drawn.taskRound),
    status,
  })

  const target: SaveTarget = { ...at, groupId: group.id.value ?? '', competitorId, entryId }
  // Flight numbers already used come from the entry itself; the gap and
  // result views only fill in while it loads.
  const knownSequences = entryView.data
    ? entryView.data.flights.map((f) => f.sequence)
    : [
        ...gaps.flatMap((g) => g.flights.map((f) => f.sequence)),
        ...(result.data ?? []).flatMap((g) =>
          g.results
            .filter((r) => r.competitorRef.value === competitorId)
            .flatMap((r) => r.flights.map((f) => f.sequence)),
        ),
      ]

  return (
    <Stack gap="md">
      {header}
      {ownNav}

      {saved && (
        <Alert color="green" role="status" title="Saved">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">SoarScore has it. Its result is below.</Text>
            {nextOwn ? (
              <ButtonLink
                size="xs"
                to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
                params={{
                  competitionId: at.competitionId,
                  phase: String(nextOwn.phaseOrdinal),
                  round: String(nextOwn.roundOrdinal),
                  taskRound: String(nextOwn.taskRoundOrdinal),
                  competitorId,
                }}
              >
                Your next group
              </ButtonLink>
            ) : next ? (
              <ButtonLink
                size="xs"
                to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
                params={{ ...taskRoundParams, competitorId: next }}
              >
                Next pilot not recorded
              </ButtonLink>
            ) : selfEntry ? (
              <ButtonLink
                size="xs"
                variant="light"
                to="/competitions/$competitionId/score"
                params={{ competitionId: at.competitionId }}
              >
                Back to the rounds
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
      ) : !isOwn ? (
        <Alert color="gray" role="group" title="Scores can't be entered here">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">In this competition pilots enter only their own scores.</Text>
            {liveOwnId && (
              <ButtonLink
                size="xs"
                to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
                params={{ ...taskRoundParams, competitorId: liveOwnId }}
              >
                Enter your own score
              </ButtonLink>
            )}
          </Stack>
        </Alert>
      ) : (
        <PilotWork
          key={generation}
          target={target}
          task={task}
          instruments={instruments}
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
      {isOrganiser(person) && (
        <EntryRulings
          at={at}
          competitorId={competitorId}
          groupId={target.groupId}
          penalties={competition.adoptedRules.definition.penalties ?? []}
        />
      )}
      {!refusal &&
        isOwn &&
        reflights.map((reflight) => (
          <ReflightEntry
            key={reflight.id.value}
            at={at}
            competitorId={competitorId}
            entry={reflight}
            task={task}
            instruments={instruments}
            recording={recording}
          />
        ))}
      {ownNav}
    </Stack>
  )
}

/** A reflight entry the pilot holds in this task-round, with its own capture and amend (reflights.md WI-4). */
function ReflightEntry({
  at,
  competitorId,
  entry,
  task,
  instruments,
  recording,
}: {
  at: TaskRoundRef
  competitorId: string
  entry: Schema<'EntryView'>
  task: TaskDefinition
  instruments: Schema<'DeclaredInstrument'>[]
  recording: Recording
}) {
  const [generation, setGeneration] = useState(0)
  const entryId = entry.id.value ?? ''
  const target: SaveTarget = { ...at, groupId: entry.groupRef.value ?? '', competitorId, entryId }
  const gaps = recording.groups.flatMap((g) => g.metricGaps).filter((g) => g.entryRef.value === entryId)
  const role = entry.role === 'Entitled' ? 'Entitled to re-fly' : 'Filler'
  return (
    <Stack gap="lg" component="section" aria-label={`Reflight entry: ${role}`}>
      <Stack gap={2}>
        <Title order={3} size="h4">
          {`Reflight: ${role}`}
        </Title>
        {entry.countsForRoundOrdinal !== null && (
          <Text size="sm" c="dimmed">
            {`Counts for round ${entry.countsForRoundOrdinal}`}
          </Text>
        )}
      </Stack>
      <PilotWork
        key={generation}
        target={target}
        task={task}
        instruments={instruments}
        entered
        draftEntryId={entryId}
        gaps={gaps}
        knownSequences={entry.flights.map((f) => f.sequence)}
        entryView={entry}
        onSaved={() => setGeneration((g) => g + 1)}
      />
    </Stack>
  )
}

/**
 * Step between the pilot's own groups in draw order, without returning to
 * the round list. Shown only in own-entry mode on the pilot's own page.
 */
function OwnGroupNav({
  at,
  competitorId,
  prev,
  next,
}: {
  at: TaskRoundRef
  competitorId: string
  prev: TaskRoundRef | undefined
  next: TaskRoundRef | undefined
}) {
  return (
    <Group justify="space-between" component="nav" aria-label="Your groups">
      {prev ? (
        <ButtonLink
          size="sm"
          variant="light"
          to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
          params={{
            competitionId: at.competitionId,
            phase: String(prev.phaseOrdinal),
            round: String(prev.roundOrdinal),
            taskRound: String(prev.taskRoundOrdinal),
            competitorId,
          }}
        >
          {'<< Previous'}
        </ButtonLink>
      ) : (
        <Button size="sm" variant="light" disabled>
          {'<< Previous'}
        </Button>
      )}
      {next ? (
        <ButtonLink
          size="sm"
          to="/competitions/$competitionId/score/$phase/$round/$taskRound/$competitorId"
          params={{
            competitionId: at.competitionId,
            phase: String(next.phaseOrdinal),
            round: String(next.roundOrdinal),
            taskRound: String(next.taskRoundOrdinal),
            competitorId,
          }}
        >
          {'Next >>'}
        </ButtonLink>
      ) : (
        <Button size="sm" variant="light" disabled>
          {'Next >>'}
        </Button>
      )}
    </Group>
  )
}

/** The form and corrections, sharing one draft. Remounted after each save, from fresh reads. */
function PilotWork({
  target,
  task,
  instruments,
  entered,
  draftEntryId,
  gaps,
  knownSequences,
  entryView,
  onSaved,
}: {
  target: SaveTarget
  task: TaskDefinition
  instruments: Schema<'DeclaredInstrument'>[]
  /** Whether the engine already holds an entry for the pilot. */
  entered: boolean
  /** The entry this form is for, when it isn't the pilot's Original (its draft is its own). */
  draftEntryId?: string
  gaps: Schema<'EntryGapsView'>[]
  knownSequences: number[]
  entryView: Schema<'EntryView'> | undefined
  onSaved: () => void
}) {
  const person = usePerson()
  // Read once, when the draft is made: the form is remounted after each save.
  const initial = useCallback(
    (): Draft => ({ rows: initialRows(task, entered, gaps), journal: emptyJournal() }),
    [task, entered, gaps],
  )
  const key = draftKey(target, target.competitorId, draftEntryId)
  const { draft, restored, update, discard } = useDraft(key, draftOwner(person), initial)

  const correctRecorded = (sequence: number, metric: string, current: MeasuredValue) =>
    update((d) => ({
      ...d,
      amend: { sequence: String(sequence), metric, value: measuredToTyped(current), reason: '', by: '' },
    }))

  return (
    <Stack gap="lg">
      {entryView && (
        <RecordedValues entry={entryView} task={task} instruments={instruments} onCorrect={correctRecorded} />
      )}
      <CaptureForm
        task={task}
        target={target}
        draft={draft}
        restored={restored}
        update={update}
        discard={discard}
        knownSequences={knownSequences}
        instruments={instruments}
        onSaved={() => {
          clearDraft(key)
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
            instruments={instruments}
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
