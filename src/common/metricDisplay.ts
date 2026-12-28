// How a metric and its values read to people: names, labels, recorded and
// consumed values. Display only, never a score (law 3); shared by the Score,
// Results and Organise areas (engineering-rigour.md WI-3).

import type { Schema } from '../api/client'

export type MetricDefinition = Schema<'MetricDefinition'>
export type MeasuredValue = Schema<'MeasuredValue'>
type DeclaredInstrument = Schema<'DeclaredInstrument'>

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

/** A metric's name with its unit, unless the name already says the unit ("Overfly seconds"). */
export function metricLabel(metric: MetricDefinition): string {
  const name = metricName(metric.name)
  return metric.unit && !saysUnit(name, metric.unit) ? `${name} (${metric.unit})` : name
}

/** How a unit symbol may be spelled out in a name. Units only, never metrics (law 4). */
const UNIT_WORDS: Record<string, readonly string[]> = {
  s: ['sec', 'secs', 'second', 'seconds'],
  m: ['metre', 'metres', 'meter', 'meters'],
}

/**
 * Whether the name's last word is the unit, as written or spelled out
 * (screen-polish.md WI-4). Only the last: "Second leg time" is an ordinal.
 */
function saysUnit(name: string, unit: string): boolean {
  const symbol = unit.trim().toLowerCase()
  const forms = [symbol, ...(UNIT_WORDS[symbol] ?? [])]
  return forms.includes(name.toLowerCase().split(' ').at(-1) ?? '')
}

/**
 * A metric's label where a declared tape reads it: the bare name, with no
 * unit. A tape reading is a mark on the tape, not a length in the scale's
 * unit, so "Landing distance (m)" would mislead.
 */
export function metricLabelFor(metric: MetricDefinition, instrument?: DeclaredInstrument | null): string {
  return bareOrUnit(metric, instrument != null)
}

/**
 * A metric's label beside a recorded value: a duration reads M:SS, so the
 * seconds unit would mislead and is dropped; a tape reading keeps its bare
 * name. Everything else carries its unit.
 */
export function metricLabelForValue(metric: MetricDefinition, instrument?: DeclaredInstrument | null): string {
  return bareOrUnit(metric, instrument != null || readsAsDuration(metric))
}

function bareOrUnit(metric: MetricDefinition, bare: boolean): string {
  return bare ? metricName(metric.name) : metricLabel(metric)
}

/** Whether a metric's value reads as minutes and seconds rather than plain seconds. Display only. */
function readsAsDuration(metric: MetricDefinition | undefined): boolean {
  // eslint-disable-next-line laws/no-class-specific-logic -- law 4 debt: see kanban/tech-debt.md
  return metric?.kind === 'Number' && metric.name === 'flightTime'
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
  if (readsAsDuration(metric) && typeof value.number === 'number') return formatFlightTime(value.number)
  return formatValue(value)
}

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
