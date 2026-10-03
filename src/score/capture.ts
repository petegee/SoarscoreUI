// What the scorer's screens read from the competition, and the capture
// composite itself (kanban/in-progress/score-capture.md). Everything that
// varies by class comes from the class definition the competition adopted
// (law 4); every number shown as a score is the engine's (law 3).

import type { EngineClient, Schema } from '../api/client'
import { isApiError } from '../api/errors'

type Competition = Schema<'Competition'>
export type TaskDefinition = Schema<'TaskDefinition'>
export type MetricDefinition = Schema<'MetricDefinition'>
export type MeasuredValue = Schema<'MeasuredValue'>

/** Where a task-round sits. Phase is 0-based; round and task-round are 1-based. */
export interface TaskRoundRef {
  competitionId: string
  phaseOrdinal: number
  roundOrdinal: number
  taskRoundOrdinal: number
}

/** A route's ordinal, or `undefined` when it isn't a whole number from `min`. */
export function ordinal(text: string, min: number): number | undefined {
  if (!/^\d+$/.test(text)) return undefined
  const value = Number(text)
  return value >= min ? value : undefined
}

/** A task-round of the competition's live draw, with its round. */
export interface DrawnTaskRound {
  ref: TaskRoundRef
  taskRound: Schema<'TaskRound'>
  /** Whether its round has more than one task-round, so labels name the task-round too. */
  multiTask: boolean
}

/** Every task-round drawn, round by round, in the engine's order. */
export function drawnTaskRounds(competition: Competition): DrawnTaskRound[] {
  return competition.phases.flatMap((phase) =>
    phase.rounds.flatMap((round) =>
      round.taskRounds.map((taskRound) => ({
        ref: {
          competitionId: competition.id.value ?? '',
          phaseOrdinal: phase.ordinal,
          roundOrdinal: round.ordinal,
          taskRoundOrdinal: taskRound.ordinal,
        },
        taskRound,
        multiTask: round.taskRounds.length > 1,
      })),
    ),
  )
}

export function findTaskRound(competition: Competition, ref: TaskRoundRef): DrawnTaskRound | undefined {
  return drawnTaskRounds(competition).find(
    (drawn) =>
      drawn.ref.phaseOrdinal === ref.phaseOrdinal &&
      drawn.ref.roundOrdinal === ref.roundOrdinal &&
      drawn.ref.taskRoundOrdinal === ref.taskRoundOrdinal,
  )
}

/** Whether the phase holding the task-round has an accepted draw: entries open only then. */
export function drawAccepted(competition: Competition, phaseOrdinal: number): boolean {
  return competition.phases.find((phase) => phase.ordinal === phaseOrdinal)?.draw.status === 'accepted'
}

/**
 * The task a task-round flies, found by its code across every phase the class
 * defines, as the engine finds it (Competition.cs `OpenEntry`): the draw's
 * phase ordinals and the rulebook's are unrelated.
 */
export function taskDefinition(competition: Competition, taskRef: string): TaskDefinition | undefined {
  for (const phase of competition.adoptedRules.definition.phases) {
    const task = phase.tasks.find((t) => t.code === taskRef)
    if (task) return task
  }
  return undefined
}

/** "Round 2 · Duration", or "Round 2, task 1 · Duration" where a round has several. */
export function taskRoundLabel(competition: Competition, drawn: DrawnTaskRound): string {
  const task = taskDefinition(competition, drawn.taskRound.taskRef)?.name ?? drawn.taskRound.taskRef
  const where = drawn.multiTask
    ? `Round ${drawn.ref.roundOrdinal}, task ${drawn.ref.taskRoundOrdinal}`
    : `Round ${drawn.ref.roundOrdinal}`
  return `${where} · ${task}`
}

/** A closed task-round takes no new entries (`openEntry.taskRoundClosed`). */
export function isClosed(taskRound: Schema<'TaskRound'>): boolean {
  return taskRound.state === 'Complete' || taskRound.state === 'Annulled'
}

/** The drawn group the competitor flies in, if any. */
export function groupOf(taskRound: Schema<'TaskRound'>, competitorId: string): Schema<'Group'> | undefined {
  return taskRound.groups.find((group) => group.competitorRefs.some((ref) => ref.value === competitorId))
}

/**
 * A metric's name as people read it: the class's identifier split into words,
 * with its unit. "landedWithin75m" reads "Landed within 75m".
 */
export function metricName(name: string): string {
  const words = name
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function metricLabel(metric: MetricDefinition): string {
  return metric.unit ? `${metricName(metric.name)} (${metric.unit})` : metricName(metric.name)
}

/** A value as people read it: a flag is yes or no. */
export function formatValue(value: MeasuredValue | null | undefined): string {
  if (!value) return ''
  if (value.kind === 'Flag') return value.flag ? 'yes' : 'no'
  return String(value.number ?? '')
}

/**
 * How many flight rows a new entry starts with: the count the task's flight
 * selection names (last N, best N, exactly N), otherwise one. More can be
 * added; this only saves typing.
 */
export function initialFlightCount(task: TaskDefinition): number {
  const selection = task.flights as { count?: number }
  const count = typeof selection.count === 'number' && selection.count > 0 ? selection.count : 1
  const max = maxLaunches(task)
  return max === undefined ? count : Math.min(count, max)
}

/** The task's launch limit, where it is a number. One bound to a parameter isn't known here. */
export function maxLaunches(task: TaskDefinition): number | undefined {
  const max = task.timing.maxLaunches
  return typeof max === 'number' ? max : undefined
}

// ---- The form ---------------------------------------------------------------

/**
 * What the scorer typed for one metric. A number is kept as typed; a flag is
 * '' (not recorded), 'yes' or 'no'. Empty means not recorded: officials record
 * exceptions, and an absent metric resolves to the class's assumed value.
 */
export type Typed = string

export interface FlightRow {
  /** Stable React key; never sent. */
  key: string
  /** The flight's number, as typed. It is sent as given, never taken from the row's position. */
  sequence: string
  /** Whether the flight is already open on the entry, so its number is fixed. */
  existing: boolean
  /** The metrics this row offers: all of them, or only the missing ones on an existing flight. */
  metrics: string[]
  values: Record<string, Typed>
}

let nextRow = 0
/** A fresh React key for a flight row. */
export const rowKey = () => `row-${Date.now().toString(36)}-${++nextRow}`

/** The typed value as the engine wants it, or `undefined` when nothing was typed. */
export function toMeasured(metric: MetricDefinition, typed: Typed | undefined): MeasuredValue | undefined | 'invalid' {
  const text = (typed ?? '').trim()
  if (text === '') return undefined
  if (metric.kind === 'Flag') {
    if (text === 'yes') return { kind: 'Flag', flag: true }
    if (text === 'no') return { kind: 'Flag', flag: false }
    return 'invalid'
  }
  const number = Number(text.replace(',', '.'))
  return Number.isFinite(number) ? { kind: 'Number', number } : 'invalid'
}

export function parseSequence(text: string): number | undefined {
  const trimmed = text.trim()
  if (!/^\d+$/.test(trimmed)) return undefined
  const sequence = Number(trimmed)
  return sequence >= 1 ? sequence : undefined
}

/** One flight to save: its number and the values typed for it. */
export interface PlannedFlight {
  sequence: number
  existing: boolean
  values: { metric: string; value: MeasuredValue }[]
}

export type Plan =
  | { ok: true; flights: PlannedFlight[] }
  | { ok: false; problems: string[] }

/** The flights with something typed, checked before anything is sent. */
export function planSave(rows: FlightRow[], metrics: MetricDefinition[]): Plan {
  const problems: string[] = []
  const flights: PlannedFlight[] = []
  const seen = new Set<number>()
  for (const row of rows) {
    const values: PlannedFlight['values'] = []
    for (const name of row.metrics) {
      const metric = metrics.find((m) => m.name === name)
      if (!metric) continue
      const value = toMeasured(metric, row.values[name])
      if (value === 'invalid') problems.push(`${metricName(name)} must be a number.`)
      else if (value) values.push({ metric: name, value })
    }
    if (values.length === 0) continue
    const sequence = parseSequence(row.sequence)
    if (sequence === undefined) {
      problems.push('Each flight needs its number: 1, 2, 3…')
      continue
    }
    if (seen.has(sequence)) {
      problems.push(`Flight ${sequence} is listed twice.`)
      continue
    }
    seen.add(sequence)
    flights.push({ sequence, existing: row.existing, values })
  }
  if (problems.length === 0 && flights.length === 0) problems.push('Type at least one value.')
  return problems.length > 0 ? { ok: false, problems: [...new Set(problems)] } : { ok: true, flights }
}

// ---- Saving -------------------------------------------------------------------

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
  value: MeasuredValue
}

export interface SaveTarget extends TaskRoundRef {
  groupId: string
  competitorId: string
  /** The live entry the reads already know, if any. */
  entryId?: string
}

/**
 * Records a flight: `open-entry` → `open-flight` → `capture-measurement`, the
 * one composite (law 5). Every step that succeeds is journalled through
 * `record` before the next is sent. Replays are adopted as done
 * (docs/architecture.md §5): `openEntry.alreadyOpen`,
 * `openFlight.duplicateSequence`, and `captureMeasurement.alreadyCaptured`
 * when this device sent the same value for it before. Any other refusal stops
 * the save and is thrown.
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

  if (!journal.entryId) {
    update({ ...journal, entryId: await openEntry(engine, target) })
  }
  const entryRef = { value: journal.entryId! }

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

    for (const { metric, value } of flight.values) {
      const key = captureKey(flight.sequence, metric)
      const token = JSON.stringify(value)
      if (journal.captured[key] === token) continue
      const sentBefore = journal.sent[key]
      update({ ...journal, sent: { ...journal.sent, [key]: token } })
      try {
        await engine.command('/capture-measurement', { entryRef, flightSequence: flight.sequence, metric, value })
      } catch (error) {
        if (!isApiError(error, 'captureMeasurement.alreadyCaptured')) throw error
        if (sentBefore !== token) {
          // Someone else's value: forget this send, so a retry isn't taken
          // for a replay of it.
          const sent = { ...journal.sent }
          if (sentBefore === undefined) delete sent[key]
          else sent[key] = sentBefore
          update({ ...journal, sent })
          already.push({ sequence: flight.sequence, metric, value })
          continue
        }
      }
      update({ ...journal, captured: { ...journal.captured, [key]: token } })
    }
  }
  return already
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
    })
    return value.value ?? ''
  } catch (error) {
    if (!isApiError(error, 'openEntry.alreadyOpen')) throw error
    // The refusal names no entry, so find the live one.
    const existing = await findOriginalEntry(engine, target)
    if (!existing) throw error
    return existing
  }
}

/**
 * The competitor's `Original` entry in the task-round. `/entries` can't tell
 * a live entry from an annulled one, so more than one is ambiguous and
 * answers nothing (kanban/blocked/ss_entry-measurements-read.md).
 */
export async function findOriginalEntry(
  engine: EngineClient,
  target: TaskRoundRef & { competitorId: string },
): Promise<string | undefined> {
  const entries = await engine.query('/entries', {
    CompetitionRef: target.competitionId,
    PhaseOrdinal: target.phaseOrdinal,
    RoundOrdinal: target.roundOrdinal,
    TaskRoundOrdinal: target.taskRoundOrdinal,
    CompetitorRef: target.competitorId,
  })
  const originals = entries.filter((entry) => entry.role === 'Original')
  return originals.length === 1 ? originals[0].id.value : undefined
}
