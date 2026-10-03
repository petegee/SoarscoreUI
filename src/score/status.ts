// Where each pilot stands in a task-round, from the engine's recording view
// (kanban/in-progress/score-capture.md WI-3, WI-4). The view states facts and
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

/** How many expected pilots have no entry yet: the length of the engine's lists. */
export function notRecordedCount(recording: Recording): { notRecorded: number; expected: number } {
  return recording.groups.reduce(
    (counts, group) => ({
      notRecorded: counts.notRecorded + group.notRecordedCompetitorRefs.length,
      expected: counts.expected + group.expectedCompetitorRefs.length,
    }),
    { notRecorded: 0, expected: 0 },
  )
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
