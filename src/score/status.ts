// Where each pilot stands in a task-round, from the engine's recording view
// (score-capture.md WI-3, WI-4). The view states facts and
// never a verdict, so neither does this: "recorded" means nothing the class
// can't assume is missing, not that the scores are right or final.

import type { Schema } from '../api/client'

type Recording = Schema<'TaskRoundRecordingView'>

export type PilotStatus =
  | { kind: 'notRecorded' }
  | { kind: 'noFlights' }
  /** Flights missing a metric the class has no assumed value for. */
  | { kind: 'missing'; flights: { sequence: number; metrics: string[] }[] }
  | { kind: 'recorded' }
  /** Not expected in this task-round: withdrawn, or not drawn here. */
  | { kind: 'notExpected' }

export function pilotStatus(recording: Recording, competitorId: string): PilotStatus {
  const has = (refs: Schema<'CompetitorId'>[]) => refs.some((ref) => ref.value === competitorId)
  const group = recording.groups.find((g) => has(g.expectedCompetitorRefs))
  if (!group) return { kind: 'notExpected' }
  if (has(group.notRecordedCompetitorRefs)) return { kind: 'notRecorded' }
  if (has(group.recordedWithoutFlightCompetitorRefs)) return { kind: 'noFlights' }

  const assumed = new Set(recording.metrics.filter((m) => m.whenNotRecorded).map((m) => m.name))
  const flights = gapsOf(recording, competitorId)
    .flatMap((entry) => entry.flights)
    .map((flight) => ({
      sequence: flight.sequence,
      metrics: flight.missingMetrics.filter((metric) => !assumed.has(metric)),
    }))
    .filter((flight) => flight.metrics.length > 0)
  return flights.length > 0 ? { kind: 'missing', flights } : { kind: 'recorded' }
}

/** The competitor's `Original` entries that have a flight missing a metric. */
export function gapsOf(recording: Recording, competitorId: string): Schema<'EntryGapsView'>[] {
  return recording.groups
    .flatMap((group) => group.metricGaps)
    .filter((entry) => entry.competitorRef.value === competitorId && entry.role === 'Original')
}

/** The next pilot after `competitorId` with no entry, in draw order, if any. */
export function nextNotRecorded(recording: Recording, competitorId: string): string | undefined {
  const waiting = recording.groups.flatMap((group) =>
    group.expectedCompetitorRefs
      .filter((ref) => group.notRecordedCompetitorRefs.some((n) => n.value === ref.value))
      .map((ref) => ref.value ?? ''),
  )
  const order = recording.groups.flatMap((group) => group.expectedCompetitorRefs.map((ref) => ref.value ?? ''))
  const here = order.indexOf(competitorId)
  const after = waiting.find((id) => order.indexOf(id) > here)
  return after ?? waiting.find((id) => id !== competitorId)
}

export function statusLabel(status: PilotStatus): { text: string; color: string } {
  switch (status.kind) {
    case 'notRecorded':
      return { text: 'Not recorded', color: 'red' }
    case 'noFlights':
      return { text: 'No flights', color: 'orange' }
    case 'missing':
      return { text: 'Missing values', color: 'yellow' }
    case 'recorded':
      return { text: 'Recorded', color: 'green' }
    case 'notExpected':
      return { text: 'Not flying', color: 'gray' }
  }
}

/** What decides whether a new entry may be opened for the pilot here. */
export interface CaptureFacts {
  /** The engine already holds the pilot's live entry: values can always be added and corrected. */
  hasEntry: boolean
  /** The engine holds more than one `Original` entry and can't say which is live. */
  ambiguous: boolean
  withdrawn: boolean
  /** Whether the phase's draw is accepted: entries open only then. */
  drawAccepted: boolean
  /** The task-round is complete or annulled (`openEntry.taskRoundClosed`). */
  closed: boolean
  status: PilotStatus
}

/**
 * Why scores can't be entered for the pilot here, or `undefined` when they
 * can. Only structural refusals (law 6): a pilot already entered can always
 * have values added and corrected, so only opening a new entry is refused.
 */
export function captureRefusal(facts: CaptureFacts): string | undefined {
  if (facts.hasEntry) return undefined
  if (facts.ambiguous)
    return "SoarScore holds more than one entry for this pilot here, and can't say which is live. Ask an organiser to look at it."
  if (facts.withdrawn) return 'This pilot has withdrawn, so no new entry can be opened for them.'
  if (!facts.drawAccepted) return "The draw hasn't been accepted yet, so scores can't be entered."
  if (facts.closed && facts.status.kind === 'notRecorded')
    return 'This task-round has been completed or annulled. An organiser must reopen it before this pilot can be entered.'
  return undefined
}
