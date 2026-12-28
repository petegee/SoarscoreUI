// One pilot in one task-round: the form, the engine's result, and
// corrections (score-capture.md WI-5 to WI-9). Capture is
// offered whenever it is structurally possible (law 6): a closed task-round
// or a withdrawn pilot refuses only a new entry, so a pilot already entered
// can still have values added and corrected. Entry rulings live only in the
// task-round detail (director-shell-run-the-day.md WI-8); this page shows a
// read-only note when the pilot's entry is annulled.
//
// The reads and the form live in EntryCapture.tsx, shared with the
// competitor's own-entry route (competitor-shell.md WI-7). This page keeps the
// score-route behaviour: stepping between pilots and the pilot's own groups,
// reflights and rulings.

import { Alert, Button, Group, Stack, Text } from '@mantine/core'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'
import { useRoster, useTaskRoundLabel } from '../common/queries'
import { usePerson } from '../session/person'
import { competitorEntry, isLiveCompetitor, isOrganiser } from '../shell/access'
import { AnchorLink, ButtonLink } from '../shell/links'
import { NotFound } from '../shell/NotFound'
import { LoadFailed, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import {
  ordinal,
  taskRoundLabel,
  nextOwnTaskRound,
  prevOwnTaskRound,
  type TaskDefinition,
  type TaskRoundRef,
} from '../common/taskRounds'
import type { Schema } from '../api/client'
import { EntryCaptureForm, EntryHeader } from './EntryCapture'
import { EntryOutcome } from './EntryOutcome'
import { useEntryReads, type EntryData } from './entryReads'
import { ScoreGate } from './ScoreGate'
import { nextNotRecorded } from './status'
import { SectionTitle } from '../shell/headings'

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
  const reads = useEntryReads(at, competitorId)
  if (reads.state === 'failed') return <LoadFailed error={reads.error} onRetry={reads.refetch} />
  if (reads.state === 'loading') return <PageLoader label="Loading the pilot…" />
  if (reads.state === 'missing') return <NotFound what="pilot" />
  return <PilotLoaded at={at} competitorId={competitorId} data={reads.data} />
}

function PilotLoaded({ at, competitorId, data }: { at: TaskRoundRef; competitorId: string; data: EntryData }) {
  const person = usePerson()
  const {
    competition,
    drawn,
    task,
    group,
    pilot,
    status,
    spot,
    gaps,
    mayHaveEntry,
    entry,
    entryId,
    entryView,
    entries,
    knownSequences,
    refusal,
    target,
    instruments,
  } = data
  const label = taskRoundLabel(competition, drawn)
  const [generation, setGeneration] = useState(0)
  const [saved, setSaved] = useState(false)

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
  // The capture form carries the entry's result and recorded values; when it
  // isn't shown (a refusal, or someone else's page), the card is read-only.
  const showForm = !refusal && isOwn
  const next = selfEntry ? undefined : nextNotRecorded(data.recording, competitorId)
  const nextOwn = selfEntry ? nextOwnTaskRound(competition, at, competitorId) : undefined
  const prevOwn = selfEntry ? prevOwnTaskRound(competition, at, competitorId) : undefined
  // Persistent stepping between the pilot's own groups, so they never have
  // to go back to the round list to reach the previous or next one.
  const ownNav = selfEntry && isOwn && (prevOwn || nextOwn) && (
    <OwnGroupNav at={at} competitorId={competitorId} prev={prevOwn} next={nextOwn} />
  )
  // Every live reflight entry the pilot has here, each with its own form (reflights.md WI-4).
  const reflights = (entries.data ?? []).filter(
    (e) => e.competitorRef.value === competitorId && e.role !== 'Original' && !e.annulment,
  )
  // The entry the capture form is about, when an organiser annulled it: the
  // live entry if it is the annulled one, else the pilot's annulled `Original`
  // when there is no live one. An annulled reflight is a different entry, so a
  // live Original with an annulled reflight shows no note here. The capture
  // form's refusal is explained, and organisers get a link back to the
  // task-round detail where the ruling is changed
  // (director-shell-run-the-day.md WI-8).
  const annulled = (entries.data ?? []).find(
    (e) =>
      e.competitorRef.value === competitorId &&
      e.role === 'Original' &&
      e.annulment &&
      (entryId === undefined || e.id.value === entryId),
  )

  const header = (
    <EntryHeader
      heading={label}
      group={group}
      pilotName={pilot.name}
      spot={spot}
      status={status}
      back={<PilotBackLink at={at} label={label} selfEntry={selfEntry && isOwn} />}
    />
  )

  return (
    <Stack gap="sm">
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
      {entryView.isError && <LoadFailed error={entryView.error} onRetry={() => void entryView.refetch()} />}
      {!showForm && entryView.data && (
        <EntryOutcome
          at={at}
          groupId={target.groupId}
          competitorId={competitorId}
          entryView={entryView.data}
          task={task}
          instruments={instruments}
        />
      )}

      {annulled?.annulment && (
        <Alert color="gray" role="group" title="Entry annulled">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{annulled.annulment.reason}</Text>
            <Text size="xs" c="dimmed">
              {`By ${annulled.annulment.by}, ${new Date(annulled.annulment.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`}
            </Text>
            {isOrganiser(person) && (
              <ButtonLink
                size="xs"
                variant="light"
                to="/competitions/$competitionId/organise/day/$phase/$round/$taskRound"
                params={taskRoundParams}
              >
                Open the task-round
              </ButtonLink>
            )}
          </Stack>
        </Alert>
      )}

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
        <EntryCaptureForm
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
            recording={data.recording}
          />
        ))}
      {ownNav}
    </Stack>
  )
}

function PilotBackLink({ at, label, selfEntry }: { at: TaskRoundRef; label: string; selfEntry: boolean }) {
  return selfEntry ? (
    <AnchorLink to="/competitions/$competitionId/score" params={{ competitionId: at.competitionId }} size="sm">
      ← All rounds
    </AnchorLink>
  ) : (
    <AnchorLink
      to="/competitions/$competitionId/score/$phase/$round/$taskRound"
      params={{
        competitionId: at.competitionId,
        phase: String(at.phaseOrdinal),
        round: String(at.roundOrdinal),
        taskRound: String(at.taskRoundOrdinal),
      }}
      size="sm"
    >
      ← {label}
    </AnchorLink>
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
  recording: Schema<'TaskRoundRecordingView'>
}) {
  const [generation, setGeneration] = useState(0)
  const [saved, setSaved] = useState(false)
  const entryId = entry.id.value ?? ''
  const target = { ...at, groupId: entry.groupRef.value ?? '', competitorId, entryId }
  const gaps = recording.groups.flatMap((g) => g.metricGaps).filter((g) => g.entryRef.value === entryId)
  const role = entry.role === 'Entitled' ? 'Entitled to re-fly' : 'Filler'
  return (
    <Stack gap="lg" component="section" aria-label={`Reflight entry: ${role}`}>
      <Stack gap="3xs">
        <SectionTitle>{`Reflight: ${role}`}</SectionTitle>
        {entry.countsForRoundOrdinal !== null && (
          <Text size="sm" c="dimmed">
            {`Counts for round ${entry.countsForRoundOrdinal}`}
          </Text>
        )}
      </Stack>
      {saved && (
        <Alert color="green" role="status" title="Saved">
          <Text size="sm">SoarScore has it. Its result is below.</Text>
        </Alert>
      )}
      <EntryCaptureForm
        key={generation}
        target={target}
        task={task}
        instruments={instruments}
        entered
        // A reflight the organiser just granted holds no flights: offer the form
        // as for a first entry (reflight-entry-capture.md WI-2).
        fresh={entry.flights.length === 0}
        draftEntryId={entryId}
        gaps={gaps}
        knownSequences={entry.flights.map((f) => f.sequence)}
        entryView={entry}
        onSaved={() => {
          setSaved(true)
          setGeneration((g) => g + 1)
        }}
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
