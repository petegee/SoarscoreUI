// Which collected metrics a task-round's results show, and their values, for
// the Results area's drill-down and finalised detailed view
// (results-and-standings.md; engineering-rigour.md WI-3). They only pick and
// order what the engine sent, by the task's declaration order and flight
// sequence, never by score: every number is the engine's (law 3).

import type { Schema } from '../api/client'
import type { MeasuredValue, MetricDefinition } from './metricDisplay'
import type { TaskDefinition } from './taskRounds'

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
    (a, b) =>
      (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b),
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
    // The generated schema leaves $kind optional.
    case undefined:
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

/**
 * The metrics a task scores after normalising within the group (ALES 200's
 * landing): the refs its `scoreNormalised` terms read, then any the results'
 * own `normalisedTerms` name. Ordered by the task's metric order, as the
 * columns are. Display only: nothing is added.
 */
export function normalisedMetricRefs(
  task: TaskDefinition | undefined,
  scored: readonly Schema<'GroupScoreView'>[],
): string[] {
  const seen = new Set<string>()
  for (const spec of task?.scoreNormalised ?? []) {
    const ref = specMetric(spec)
    if (ref) seen.add(ref)
  }
  for (const group of scored) {
    for (const result of group.results) {
      for (const flight of result.flights) {
        for (const term of flight.normalisedTerms) {
          if (term.metricRef) seen.add(term.metricRef)
        }
      }
    }
  }
  const order = new Map((task?.metrics ?? []).map((m, i) => [m.name, i] as const))
  return [...seen].sort(
    (a, b) =>
      (order.get(a) ?? Number.MAX_SAFE_INTEGER) - (order.get(b) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b),
  )
}

/** One metric's points from the normalised pass, across the scored flights, in flight order. */
export function normalisedPointsForMetric(
  task: TaskDefinition | undefined,
  result: Schema<'CompetitorTaskResultView'>,
  metricRef: string,
): { sequence: number; points: number }[] {
  return result.flights
    .slice()
    .sort((a, b) => a.sequence - b.sequence)
    .flatMap((flight) =>
      flight.normalisedTerms
        .filter((term) => normalisedTermMetric(task, term) === metricRef)
        .map((term) => ({ sequence: flight.sequence, points: term.points })),
    )
}

/** The metric a post-normalisation term reads, named through the class's own scoring when the ref is off. */
export function normalisedTermMetric(task: TaskDefinition | undefined, term: Schema<'ScoreTermView'>): string | null {
  if (term.metricRef) return term.metricRef
  if (!task) return null
  return specMetric(task.scoreNormalised?.[term.termIndex])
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

/**
 * The competitor's result to show: a valid original entry where there is one,
 * else the first of what scored, else the first result. Shared by the
 * finalised detailed view and a pilot's breakdown
 * (competitor-draw-and-standings.md WI-6). Pure selection of what the engine
 * sent: no arithmetic (law 3).
 */
export function pickResult(
  results: Schema<'CompetitorTaskResultView'>[] | undefined,
): Schema<'CompetitorTaskResultView'> | undefined {
  if (!results || results.length === 0) return undefined
  const valid = results.filter((result) => result.state === 'Valid')
  const original = valid.find((result) => result.role === 'Original')
  return original ?? valid[0] ?? results[0]
}
