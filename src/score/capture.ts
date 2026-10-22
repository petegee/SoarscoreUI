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
export type DeclaredInstrument = Schema<'DeclaredInstrument'>
export type ReadingScale = Schema<'ReadingScale'>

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

/** The drawn task-rounds either side of the given one, in the engine's order, for stepping between rounds. */
export function neighbours(
  competition: Competition,
  ref: TaskRoundRef,
): { previous: DrawnTaskRound | undefined; next: DrawnTaskRound | undefined } {
  const all = drawnTaskRounds(competition)
  const index = all.findIndex(
    (drawn) =>
      drawn.ref.phaseOrdinal === ref.phaseOrdinal &&
      drawn.ref.roundOrdinal === ref.roundOrdinal &&
      drawn.ref.taskRoundOrdinal === ref.taskRoundOrdinal,
  )
  if (index === -1) return { previous: undefined, next: undefined }
  return { previous: all[index - 1], next: all[index + 1] }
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

/** A task as people read it: its id prefixing its name ("Task D - Duration"). */
export function taskDisplayName(task: TaskDefinition): string {
  return `Task ${task.code} - ${task.name}`
}

/** "Round 2 · Task D - Duration", or "Round 2, task 1 · Task D - Duration" where a round has several. */
export function taskRoundLabel(competition: Competition, drawn: DrawnTaskRound): string {
  const task = taskDefinition(competition, drawn.taskRound.taskRef)
  const name = task ? taskDisplayName(task) : drawn.taskRound.taskRef
  const where = drawn.multiTask
    ? `Round ${drawn.ref.roundOrdinal}, task ${drawn.ref.taskRoundOrdinal}`
    : `Round ${drawn.ref.roundOrdinal}`
  return `${where} · ${name}`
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
 * The pilot's next task-round in draw order holding them, after `at`
 * (kanban/in-progress/capture-policy-modes.md WI-4). Own-entry navigation: a
 * pilot entering their own score goes to their own next group, not the
 * round's next unrecorded pilot. Draw order only — recording state is not
 * consulted, so an already-recorded next group still offers corrections.
 */
export function nextOwnTaskRound(
  competition: Competition,
  at: TaskRoundRef,
  competitorId: string,
): TaskRoundRef | undefined {
  const rounds = drawnTaskRounds(competition)
  const here = rounds.findIndex(
    (drawn) =>
      drawn.ref.phaseOrdinal === at.phaseOrdinal &&
      drawn.ref.roundOrdinal === at.roundOrdinal &&
      drawn.ref.taskRoundOrdinal === at.taskRoundOrdinal,
  )
  return rounds.slice(here + 1).find((drawn) => groupOf(drawn.taskRound, competitorId) !== undefined)?.ref
}

/**
 * The pilot's previous task-round in draw order holding them, before `at`.
 * The mirror of `nextOwnTaskRound`, for the own-entry Previous button: draw
 * order only, so a pilot can step back to correct an earlier group without
 * returning to the round list.
 */
export function prevOwnTaskRound(
  competition: Competition,
  at: TaskRoundRef,
  competitorId: string,
): TaskRoundRef | undefined {
  const rounds = drawnTaskRounds(competition)
  const here = rounds.findIndex(
    (drawn) =>
      drawn.ref.phaseOrdinal === at.phaseOrdinal &&
      drawn.ref.roundOrdinal === at.roundOrdinal &&
      drawn.ref.taskRoundOrdinal === at.taskRoundOrdinal,
  )
  if (here < 0) return undefined
  for (let i = here - 1; i >= 0; i--) {
    if (groupOf(rounds[i].taskRound, competitorId) !== undefined) return rounds[i].ref
  }
  return undefined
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

/**
 * A metric's label where a declared tape reads it: the bare name, with no
 * unit. A tape reading is a mark on the tape, not a length in the scale's
 * unit, so "Landing distance (m)" would mislead.
 */
export function metricLabelFor(metric: MetricDefinition, instrument?: DeclaredInstrument | null): string {
  if (instrument) return metricName(metric.name)
  return metricLabel(metric)
}

/** The declared tape reading a metric, if the competition declared one for it. */
export function instrumentFor(
  instruments: readonly DeclaredInstrument[] | undefined | null,
  metricName_: string,
): DeclaredInstrument | undefined {
  return (instruments ?? []).find((d) => d.metric === metricName_)
}

/**
 * The values a tape offers for a metric: the scale's reading set where the
 * engine gives one, otherwise each mark's reading plus the off-tape reading.
 * Order is the scale's own; duplicates are dropped.
 */
export function readingOptions(scale: ReadingScale): number[] {
  const source =
    scale.readingSet && scale.readingSet.length > 0
      ? [...scale.readingSet]
      : [...scale.marks.map((m) => m.reading), ...(scale.offScaleReading != null ? [scale.offScaleReading] : [])]
  return [...new Set(source)]
}

/** A value as people read it: a flag is yes or no. */
export function formatValue(value: MeasuredValue | null | undefined): string {
  if (!value) return ''
  if (value.kind === 'Flag') return value.flag ? 'yes' : 'no'
  return String(value.number ?? '')
}

/**
 * A recorded measurement as people read it: a flight time as M:SS, a flag as
 * yes or no. Display only, never a score.
 */
export function formatMeasurement(metric: MetricDefinition | undefined, value: MeasuredValue): string {
  if (value.kind === 'Flag') return value.flag ? 'yes' : 'no'
  // eslint-disable-next-line laws/no-class-specific-logic -- law 4 debt: see kanban/tech-debt.md
  if (metric?.name === 'flightTime' && typeof value.number === 'number') return formatFlightTime(value.number)
  return formatValue(value)
}

/** Whether the metric takes a flight time, entered as minutes plus seconds. */
export function isFlightTime(metric: MetricDefinition): boolean {
  // eslint-disable-next-line laws/no-class-specific-logic -- law 4 debt: see kanban/tech-debt.md
  return metric.kind === 'Number' && metric.name === 'flightTime'
}

/**
 * A flight time as typed, in the minutes/seconds boxes' own shape:
 * "M:SS.s". Either half may be blank while typing and counts as zero; both
 * blank means not recorded.
 */
export function joinDuration(minutes: string, seconds: string): string {
  if (minutes.trim() === '' && seconds.trim() === '') return ''
  return `${minutes.trim()}:${seconds.trim()}`
}

/**
 * The minutes/seconds boxes' text for a typed flight time: either half of a
 * "M:SS.s" value, or a plain-seconds figure (old drafts, corrected values)
 * split at 60.
 */
export function splitDuration(typed: Typed | undefined): { minutes: string; seconds: string } {
  const text = (typed ?? '').trim()
  if (text === '') return { minutes: '', seconds: '' }
  const colon = text.indexOf(':')
  if (colon >= 0) return { minutes: text.slice(0, colon).trim(), seconds: text.slice(colon + 1).trim() }
  const total = Number(text.replace(',', '.'))
  if (!Number.isFinite(total) || total < 0) return { minutes: text, seconds: '' }
  const minutes = Math.floor(total / 60)
  return { minutes: String(minutes), seconds: String(Number((total - minutes * 60).toFixed(3))) }
}

/** A "M:SS.s" (or plain-seconds) flight time as the engine wants it. */
export function toDuration(text: string): MeasuredValue | 'invalid' {
  const colon = text.indexOf(':')
  if (colon < 0) {
    const number = Number(text.replace(',', '.'))
    return Number.isFinite(number) && number >= 0 ? { kind: 'Number', number } : 'invalid'
  }
  const minutesText = text.slice(0, colon).trim()
  const secondsText = text.slice(colon + 1).trim().replace(',', '.')
  if (!/^\d*$/.test(minutesText)) return 'invalid'
  const seconds = secondsText === '' ? 0 : Number(secondsText)
  if (!Number.isFinite(seconds) || seconds < 0 || seconds >= 60) return 'invalid'
  return { kind: 'Number', number: (minutesText === '' ? 0 : Number(minutesText)) * 60 + seconds }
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

/**
 * Whether the task allows only one flight, so asking for its number is
 * pointless and no further flight can be added. The engine names these
 * tasks with the `single` flight selection (SoarScore2 commit 2e0c777):
 * `flights single` always accompanies `maxLaunches 1`. A numeric
 * `maxLaunches` of 1 also counts, for adopted rules written before the
 * selection existed; a limit bound to a parameter isn't known here.
 * The `$kind` read is widened to `string` because the generated schema
 * only learns the `single` variant once the engine deploys it.
 */
export function isSingleFlight(task: TaskDefinition): boolean {
  const kind: string | undefined = (task.flights as { $kind?: string }).$kind
  return kind === 'single' || maxLaunches(task) === 1
}

// ---- The form ---------------------------------------------------------------

/**
 * What the scorer typed for one metric. A number is kept as typed; a flight
 * time is kept as "M:SS.s"; a flag is '' (not recorded), 'yes' or 'no'.
 * Empty means not recorded: officials record exceptions, and an absent
 * metric resolves to the class's assumed value.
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
  if (isFlightTime(metric)) return toDuration(text)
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
  values: { metric: string; value: MeasuredValue; instrument: string | null }[]
}

export type Plan =
  | { ok: true; flights: PlannedFlight[] }
  | { ok: false; problems: string[] }

/** The flights with something typed, checked before anything is sent. */
export function planSave(
  rows: FlightRow[],
  metrics: MetricDefinition[],
  declared: readonly DeclaredInstrument[] = [],
): Plan {
  const problems: string[] = []
  const flights: PlannedFlight[] = []
  const seen = new Set<number>()
  for (const row of rows) {
    const values: PlannedFlight['values'] = []
    for (const name of row.metrics) {
      const metric = metrics.find((m) => m.name === name)
      if (!metric) continue
      const value = toMeasured(metric, row.values[name])
      if (value === 'invalid')
        problems.push(
          isFlightTime(metric) ? `${metricName(name)} must be minutes and seconds (seconds under 60).` : `${metricName(name)} must be a number.`,
        )
      else if (value) values.push({ metric: name, value, instrument: instrumentFor(declared, name)?.instrument ?? null })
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

/** A stored value back to what the form types: a number as typed, a flag as yes/no. */
export function measuredToTyped(value: MeasuredValue): string {
  if (value.kind === 'Flag') return value.flag ? 'yes' : 'no'
  return String(value.number ?? '')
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
        const stored = await readStored(engine, journal.entryId!)
        const found = stored?.flights
          .find((f) => f.sequence === flight.sequence)
          ?.measurements.find((m) => m.metric === metric)
        if (sentBefore === token || (found && valuesEqual(value, found.value, instrument ?? null, found.instrument ?? null))) {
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
 * The competitor's `Original` entry in the task-round: the live one.
 * `/entries` can't tell a live entry from an annulled one, so where it lists
 * more than one each is read with `/entry` and the one with no annulment is
 * taken. Zero or more than one live entry answers nothing.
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
  if (originals.length === 0) return undefined
  if (originals.length === 1) return originals[0].id.value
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

// ---- Collected metrics for the results drill-down ---------------------------

/** Seconds as M:SS with up to two decimals, trimmed ("6:40", "8:32.25"). Display only, never a score. */
export function formatFlightTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return String(totalSeconds)
  const hundredths = Math.round(totalSeconds * 100)
  const minutes = Math.floor(hundredths / 6000)
  const rest = hundredths - minutes * 6000
  const whole = Math.floor(rest / 100)
  const frac = rest % 100
  const fracText = frac === 0 ? '' : frac % 10 === 0 ? `.${frac / 10}` : `.${String(frac).padStart(2, '0')}`
  const secondsText = `${String(whole).padStart(2, '0')}${fracText}`
  return `${minutes}:${secondsText}`
}

/** A consumed metric as people read it: a flight time as M:SS, a flag as yes/no. Display only. */
export function formatConsumed(metric: MetricDefinition | undefined, metricRef: string, consumed: number): string {
  if (metric?.kind === 'Flag') return consumed ? 'yes' : 'no'
  // eslint-disable-next-line laws/no-class-specific-logic -- law 4 debt: see kanban/tech-debt.md
  if (metricRef === 'flightTime' || metric?.name === 'flightTime') return formatFlightTime(consumed)
  return String(consumed)
}

/**
 * The collected metrics the engine scored, in the task's own order, then any
 * the task doesn't name. Only metrics with a `metricRef` count directly; a
 * null ref is a lookup or computed term, named through the task's own score
 * where it reads one metric (the detailed view's `termMetric`).
 */
export function orderedMetricRefs(
  metrics: MetricDefinition[],
  scored: Schema<'GroupScoreView'>[],
  task?: TaskDefinition,
): string[] {
  const seen = new Set<string>()
  for (const group of scored) {
    for (const result of group.results) {
      for (const flight of result.flights) {
        for (const term of flight.terms) {
          const ref = term.metricRef ?? (task ? termMetric(task, term) : null)
          if (ref) seen.add(ref)
        }
      }
    }
  }
  const order = new Map(metrics.map((m, i) => [m.name, i] as const))
  return [...seen].sort(
    (a, b) => (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b),
  )
}

/** One metric's consumed values across the scored flights, in flight order. */
export function valuesForMetric(
  result: Schema<'CompetitorTaskResultView'>,
  metricRef: string,
): { sequence: number; consumed: number }[] {
  return result.flights
    .slice()
    .sort((a, b) => a.sequence - b.sequence)
    .flatMap((flight) =>
      flight.terms
        .filter((term) => term.metricRef === metricRef)
        .map((term) => ({ sequence: flight.sequence, consumed: term.metricConsumed })),
    )
}

// ---- Metrics for the finalised detailed view --------------------------------

/**
 * The metric a score term reads, naming it even when the engine leaves the
 * ref off a lookup or computed term: the term's place in the task's own
 * score names what it reads. A conditional only names a metric when both
 * branches read the same one; anything else answers null.
 */
export function termMetric(task: TaskDefinition | undefined, term: Schema<'ScoreTermView'>): string | null {
  if (term.metricRef) return term.metricRef
  if (!task) return null
  return specMetric(task.score[term.termIndex])
}

function specMetric(spec: Schema<'ScoreTerm'> | undefined): string | null {
  if (!spec) return null
  switch (spec.$kind) {
    case 'lookup':
    case 'piecewise':
    case 'rate':
      return spec.metricRef
    case 'constant':
      return null
    case 'conditional': {
      const then = specMetric(spec.then)
      const otherwise = spec.else ? specMetric(spec.else) : then
      return then !== null && then === otherwise ? then : null
    }
    default:
      return null
  }
}

/**
 * The metrics a detailed round shows: the task's own number metrics in order
 * — including ones a lookup or computed term reads without naming — then any
 * other metric the engine scored. Flags never take columns: set ones show
 * under incidents instead.
 */
export function detailedMetricRefs(task: TaskDefinition | undefined, scored: Schema<'GroupScoreView'>[]): string[] {
  const seen = new Set<string>()
  for (const group of scored) {
    for (const result of group.results) {
      for (const flight of result.flights) {
        for (const term of flight.terms) {
          const ref = termMetric(task, term)
          if (ref) seen.add(ref)
        }
      }
    }
  }
  const names = new Set((task?.metrics ?? []).map((m) => m.name))
  const declared = (task?.metrics ?? []).filter((m) => m.kind !== 'Flag').map((m) => m.name)
  const extras = [...seen].filter((ref) => !names.has(ref)).sort((a, b) => a.localeCompare(b))
  return [...declared, ...extras]
}

/** One metric's consumed values across the scored flights, in flight order, naming lookup-read metrics too. */
export function detailValuesForMetric(
  task: TaskDefinition | undefined,
  result: Schema<'CompetitorTaskResultView'>,
  metricRef: string,
): { sequence: number; consumed: number }[] {
  return result.flights
    .slice()
    .sort((a, b) => a.sequence - b.sequence)
    .flatMap((flight) =>
      flight.terms
        .filter((term) => termMetric(task, term) === metricRef)
        .map((term) => ({ sequence: flight.sequence, consumed: term.metricConsumed })),
    )
}

/** One metric's recorded values across an entry's flights, in flight order: what was captured, not what scored. */
export function recordedValuesForMetric(
  entry: Schema<'EntryView'> | undefined,
  metricRef: string,
): { sequence: number; value: MeasuredValue }[] {
  if (!entry) return []
  return entry.flights
    .slice()
    .sort((a, b) => a.sequence - b.sequence)
    .flatMap((flight) =>
      flight.measurements
        .filter((m) => m.metric === metricRef)
        .map((m) => ({ sequence: flight.sequence, value: m.value })),
    )
}

/**
 * The flags a pilot set that differ from what the class assumes: the
 * recorded things that change scoring, for the incidents column. Scored
 * values count first, recorded ones where scoring read nothing; an
 * unrecorded flag with an assumed value changes nothing and stays out.
 */
export function flagIncidents(
  task: TaskDefinition | undefined,
  result: Schema<'CompetitorTaskResultView'> | undefined,
  entry: Schema<'EntryView'> | undefined,
): { metricRef: string; value: boolean }[] {
  if (!task) return []
  const out: { metricRef: string; value: boolean }[] = []
  for (const metric of task.metrics) {
    if (metric.kind !== 'Flag') continue
    const value = resolvedFlag(task, result, entry, metric.name)
    if (value === null) continue
    const assumed = metric.whenNotRecorded
    const assumedFlag = assumed && assumed.kind === 'Flag' ? (assumed.flag ?? null) : null
    if (assumedFlag === null || value !== assumedFlag) out.push({ metricRef: metric.name, value })
  }
  return out
}

function resolvedFlag(
  task: TaskDefinition | undefined,
  result: Schema<'CompetitorTaskResultView'> | undefined,
  entry: Schema<'EntryView'> | undefined,
  metricRef: string,
): boolean | null {
  if (result) {
    const scored = detailValuesForMetric(task, result, metricRef)
    if (scored.length > 0) return scored.some((v) => v.consumed !== 0)
  }
  const flags: boolean[] = []
  for (const v of recordedValuesForMetric(entry, metricRef)) {
    if (v.value.kind === 'Flag' && typeof v.value.flag === 'boolean') flags.push(v.value.flag)
  }
  if (flags.length === 0) return null
  return flags.some((f) => f)
}
