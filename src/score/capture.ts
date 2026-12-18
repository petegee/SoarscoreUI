// The capture composite (score-capture.md WI-6): `open-entry` →
// `open-flight` → `capture-measurement`, the one composite (law 5), and the
// journal that lets a retried save resume instead of repeating. What is
// typed is read in typed.ts; every number shown as a score is the engine's
// (law 3).

import type { EngineClient, Schema } from '../api/client'
import { isApiError } from '../api/errors'
import type { MeasuredValue } from '../common/metricDisplay'
import type { TaskRoundRef } from '../common/taskRounds'
import type { PlannedFlight } from './typed'

/**
 * What this device has done towards a save, kept with the draft so a retry
 * resumes instead of repeating (WI-6). Keys are `<flight>:<metric>`; values
 * are the measured value as JSON.
 */
export interface Journal {
  entryId?: string
  opened: number[]
  /** Captures the engine confirmed, or adopted as replays. */
  captured: Record<string, string>
  /** Captures this device has sent, whatever came back. */
  sent: Record<string, string>
}

export const emptyJournal = (): Journal => ({ opened: [], captured: {}, sent: {} })

export const captureKey = (sequence: number, metric: string) => `${sequence}:${metric}`

/** A metric the engine already holds a value for, which this save didn't send. */
export interface AlreadyRecorded {
  sequence: number
  metric: string
  /** What SoarScore holds (never what this phone typed). */
  value: MeasuredValue
  instrument: string | null
  capturedAt: string
  amendments: Schema<'Amendment'>[]
  /** What this save attempted, for offering the correction. */
  sentValue: MeasuredValue
}

/** Whether a sent value matches what SoarScore holds: kind, number/flag and instrument, exact. */
export function valuesEqual(
  sent: MeasuredValue,
  stored: MeasuredValue,
  sentInstrument: string | null = null,
  storedInstrument: string | null = null,
): boolean {
  if (sent.kind !== stored.kind) return false
  if (sent.kind === 'Flag' ? sent.flag !== stored.flag : sent.number !== stored.number) return false
  return (sentInstrument ?? null) === (storedInstrument ?? null)
}

export interface SaveTarget extends TaskRoundRef {
  groupId: string
  competitorId: string
  /** The live entry the reads already know, if any. */
  entryId?: string
  /** Set when the entry is a flight of one of the group's dummy slots (fill-open-dummy.md WI-4): the competitor is its flyer, from outside the group. */
  dummyLabel?: string
}

/**
 * Records a flight: `open-entry` → `open-flight` → `capture-measurement`, the
 * one composite (law 5). Every step that succeeds is journalled through
 * `record` before the next is sent. Replays are adopted as done
 * (docs/architecture.md §5): `openEntry.alreadyOpen`,
 * `openFlight.duplicateSequence`, and `captureMeasurement.alreadyCaptured`
 * when SoarScore holds the value sent, or when this phone sent it before
 * (the engine stores a rounded value the UI must not compute). Any other
 * refusal stops the save and is thrown.
 */
export async function saveFlights(
  engine: EngineClient,
  target: SaveTarget,
  flights: PlannedFlight[],
  start: Journal,
  record: (journal: Journal) => void,
): Promise<AlreadyRecorded[]> {
  let journal: Journal = { ...start, entryId: start.entryId ?? target.entryId }
  const update = (next: Journal) => {
    journal = next
    record(next)
  }

  let entryId = journal.entryId
  if (!entryId) {
    entryId = await openEntry(engine, target)
    update({ ...journal, entryId })
  }
  const entryRef = { value: entryId }

  const already: AlreadyRecorded[] = []
  for (const flight of flights) {
    if (!flight.existing && !journal.opened.includes(flight.sequence)) {
      try {
        await engine.command('/open-flight', { entryRef, sequence: flight.sequence })
      } catch (error) {
        if (!isApiError(error, 'openFlight.duplicateSequence')) throw error
      }
      update({ ...journal, opened: [...journal.opened, flight.sequence] })
    }

    for (const { metric, value, instrument } of flight.values) {
      const key = captureKey(flight.sequence, metric)
      const token = JSON.stringify({ value, instrument: instrument ?? null })
      if (journal.captured[key] === token) continue
      const sentBefore = journal.sent[key]
      update({ ...journal, sent: { ...journal.sent, [key]: token } })
      try {
        await engine.command('/capture-measurement', {
          entryRef,
          flightSequence: flight.sequence,
          metric,
          value,
          ...(instrument ? { instrument } : {}),
        })
      } catch (error) {
        if (!isApiError(error, 'captureMeasurement.alreadyCaptured')) throw error
        const stored = await readStored(engine, entryId)
        const found = stored?.flights
          .find((f) => f.sequence === flight.sequence)
          ?.measurements.find((m) => m.metric === metric)
        if (
          sentBefore === token ||
          (found && valuesEqual(value, found.value, instrument ?? null, found.instrument ?? null))
        ) {
          update({ ...journal, captured: { ...journal.captured, [key]: token } })
          continue
        }
        // Someone else's value: forget this send, so a retry isn't taken
        // for a replay of it.
        const sent = { ...journal.sent }
        if (sentBefore === undefined) delete sent[key]
        else sent[key] = sentBefore
        update({ ...journal, sent })
        already.push({
          sequence: flight.sequence,
          metric,
          value: found?.value ?? value,
          instrument: found?.instrument ?? null,
          capturedAt: found?.capturedAt ?? '',
          amendments: found ? [...found.amendments] : [],
          sentValue: value,
        })
        continue
      }
      update({ ...journal, captured: { ...journal.captured, [key]: token } })
    }
  }
  return already
}

async function readStored(engine: EngineClient, entryId: string): Promise<Schema<'EntryView'> | undefined> {
  try {
    return await engine.query('/entry', { Id: entryId })
  } catch {
    return undefined
  }
}

async function openEntry(engine: EngineClient, target: SaveTarget): Promise<string> {
  try {
    const { value } = await engine.command('/open-entry', {
      competitionRef: { value: target.competitionId },
      phaseOrdinal: target.phaseOrdinal,
      roundOrdinal: target.roundOrdinal,
      taskRoundOrdinal: target.taskRoundOrdinal,
      groupRef: { value: target.groupId },
      competitorRef: { value: target.competitorId },
      ...(target.dummyLabel ? { dummyLabel: target.dummyLabel } : {}),
    })
    return value.value ?? ''
  } catch (error) {
    // A dummy slot is flown once: its refusals (`openEntry.dummyAlreadyFlown`) are shown, never adopted.
    if (target.dummyLabel || !isApiError(error, 'openEntry.alreadyOpen')) throw error
    // The refusal names no entry, so find the live one.
    const existing = await findOriginalEntry(engine, target)
    if (!existing) throw error
    return existing
  }
}

/**
 * The competitor's `Original` entry in the task-round: the live one. With a
 * `groupId` only that group's entries count: a pilot who also flew a dummy
 * elsewhere in the task-round has a second `Original` entry there, which is
 * not their own (fill-open-dummy.md WI-1).
 * `/entries` can't tell a live entry from an annulled one, so where it lists
 * more than one each is read with `/entry` and the one with no annulment is
 * taken. Zero or more than one live entry answers nothing.
 */
export async function findOriginalEntry(
  engine: EngineClient,
  target: TaskRoundRef & { competitorId: string; groupId?: string },
): Promise<string | undefined> {
  const entries = await engine.query('/entries', {
    CompetitionRef: target.competitionId,
    PhaseOrdinal: target.phaseOrdinal,
    RoundOrdinal: target.roundOrdinal,
    TaskRoundOrdinal: target.taskRoundOrdinal,
    CompetitorRef: target.competitorId,
  })
  const originals = entries.filter(
    (entry) => entry.role === 'Original' && (target.groupId === undefined || entry.groupRef.value === target.groupId),
  )
  const [only, ...others] = originals
  if (only === undefined) return undefined
  if (others.length === 0) return only.id.value
  const live: string[] = []
  for (const entry of originals) {
    const id = entry.id.value
    if (!id) continue
    try {
      const view = await engine.query('/entry', { Id: id })
      if (!view.annulment) live.push(id)
    } catch {
      // An unreadable entry can't prove it is live; it keeps the answer ambiguous.
    }
  }
  return live.length === 1 ? live[0] : undefined
}
