// What the scorer types, read into what the engine takes
// (score-capture.md WI-5, WI-6): the form's flight rows, flight times as
// minutes and seconds, tape readings, and the checks run before anything is
// sent. Everything that varies by class comes from the class definition the
// competition adopted (law 4). Parsing a typed value isn't score arithmetic
// (law 3): scores are the engine's.

import type { Schema } from '../api/client'
import { metricName, type MeasuredValue, type MetricDefinition } from '../common/metricDisplay'
import type { TaskDefinition } from '../common/taskRounds'

export type DeclaredInstrument = Schema<'DeclaredInstrument'>
export type ReadingScale = Schema<'ReadingScale'>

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

/**
 * A plain decimal as typed ("90", "1.5", ".5", "1,5"), or NaN. `Number`
 * alone would also take a sign, an exponent, hex, octal or binary
 * ("-0", "1e1", "0x10"), which no stopwatch reads.
 */
function decimal(text: string): number {
  const plain = text.trim().replace(',', '.')
  return /^(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : NaN
}

/** A "M:SS.s" (or plain-seconds) flight time as the engine wants it. */
export function toDuration(text: string): MeasuredValue | 'invalid' {
  const colon = text.indexOf(':')
  if (colon < 0) {
    const number = decimal(text)
    return Number.isFinite(number) ? { kind: 'Number', number } : 'invalid'
  }
  const minutesText = text.slice(0, colon).trim()
  const secondsText = text.slice(colon + 1).trim()
  if (!/^\d*$/.test(minutesText)) return 'invalid'
  const seconds = secondsText === '' ? 0 : decimal(secondsText)
  if (!Number.isFinite(seconds) || seconds >= 60) return 'invalid'
  // Back to the decimal typed: "1:11.165" is 71.165, where the float sum
  // alone gives 71.16499999999999. Parsing, not score arithmetic (law 3).
  const places = Math.min(secondsText.split(/[.,]/)[1]?.length ?? 0, 100)
  const total = (minutesText === '' ? 0 : Number(minutesText)) * 60 + seconds
  return { kind: 'Number', number: Number(total.toFixed(places)) }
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
 */
export function isSingleFlight(task: TaskDefinition): boolean {
  return task.flights.$kind === 'single' || maxLaunches(task) === 1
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

/**
 * Something typed that can't be sent, and where it is: a row's flight number
 * (no `metric`) or one of its metrics. A problem with no `row` belongs to the
 * form as a whole.
 */
export interface Problem {
  message: string
  row?: string
  metric?: string
}

export type Plan = { ok: true; flights: PlannedFlight[] } | { ok: false; problems: Problem[] }

/** The flights with something typed, checked before anything is sent. */
export function planSave(
  rows: FlightRow[],
  metrics: MetricDefinition[],
  declared: readonly DeclaredInstrument[] = [],
): Plan {
  const problems: Problem[] = []
  const flights: PlannedFlight[] = []
  const seen = new Set<number>()
  for (const row of rows) {
    const values: PlannedFlight['values'] = []
    for (const name of row.metrics) {
      const metric = metrics.find((m) => m.name === name)
      if (!metric) continue
      const value = toMeasured(metric, row.values[name])
      if (value === 'invalid')
        problems.push({
          row: row.key,
          metric: name,
          message: isFlightTime(metric)
            ? `${metricName(name)} must be minutes and seconds (seconds under 60).`
            : `${metricName(name)} must be a number.`,
        })
      else if (value)
        values.push({ metric: name, value, instrument: instrumentFor(declared, name)?.instrument ?? null })
    }
    if (values.length === 0) continue
    const sequence = parseSequence(row.sequence)
    if (sequence === undefined) {
      problems.push({ row: row.key, message: 'Each flight needs its number: 1, 2, 3…' })
      continue
    }
    if (seen.has(sequence)) {
      problems.push({ row: row.key, message: `Flight ${sequence} is listed twice.` })
      continue
    }
    seen.add(sequence)
    flights.push({ sequence, existing: row.existing, values })
  }
  if (problems.length === 0 && flights.length === 0) problems.push({ message: 'Type at least one value.' })
  return problems.length > 0 ? { ok: false, problems } : { ok: true, flights }
}

/** A stored value back to what the form types: a number as typed, a flag as yes/no. */
export function measuredToTyped(value: MeasuredValue): string {
  if (value.kind === 'Flag') return value.flag ? 'yes' : 'no'
  return String(value.number ?? '')
}
