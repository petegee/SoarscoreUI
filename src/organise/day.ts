// The day board's facts (organiser-day-board.md WI-1, WI-2), as pure
// functions over the engine's reads. The recording view states only what is
// recorded, so this does too: who has no entry, who has no flight, and which
// values a flight is awaiting. Nothing here says a task-round is done (law 3).

import type { Schema } from '../api/client'

type Recording = Schema<'TaskRoundRecordingView'>
export type TaskRoundState = Schema<'TaskRoundState'>

/** One pilot the task-round is still waiting on, and what for. */
export interface Outstanding {
  competitorId: string
  groupOrdinal: number
  /** No entry; an entry with no flight; or flights awaiting values, by flight. */
  fact:
    | { kind: 'notRecorded' }
    | { kind: 'noFlights' }
    | { kind: 'awaiting'; flights: { sequence: number; metrics: string[] }[] }
}

/**
 * Who the task-round is waiting on, in draw order: the engine's lists of who
 * has no entry and who has no flight, then each flight's `awaitingCapture`
 * (the values the score is held up for; a value the class can assume isn't
 * among them).
 */
export function outstanding(recording: Recording): Outstanding[] {
  return recording.groups.flatMap((group) => {
    const has = (refs: Schema<'CompetitorId'>[], id: string) => refs.some((ref) => ref.value === id)
    return group.expectedCompetitorRefs.flatMap((ref): Outstanding[] => {
      const competitorId = ref.value ?? ''
      const base = { competitorId, groupOrdinal: group.ordinal }
      if (has(group.notRecordedCompetitorRefs, competitorId)) return [{ ...base, fact: { kind: 'notRecorded' } }]
      if (has(group.recordedWithoutFlightCompetitorRefs, competitorId))
        return [{ ...base, fact: { kind: 'noFlights' } }]
      const flights = group.metricGaps
        .filter((gaps) => gaps.competitorRef.value === competitorId)
        .flatMap((gaps) => gaps.flights)
        .filter((flight) => flight.awaitingCapture.length > 0)
        .map((flight) => ({ sequence: flight.sequence, metrics: flight.awaitingCapture }))
      return flights.length > 0 ? [{ ...base, fact: { kind: 'awaiting', flights } }] : []
    })
  })
}

/** A task-round's state as the engine names it, in words. */
export function stateText(state: TaskRoundState): string {
  switch (state) {
    case 'Drawn':
      return 'Drawn'
    case 'InProgress':
      return 'In progress'
    case 'Complete':
      return 'Complete'
    case 'Annulled':
      return 'Annulled'
  }
}

/** Whether the engine takes an annulment: anything not already annulled (`annulTaskRound.alreadyAnnulled`). */
export function mayAnnul(state: TaskRoundState): boolean {
  return state !== 'Annulled'
}

/** Whether the engine takes a reopening: only from complete or annulled (`reopenTaskRound.notClosed`). */
export function mayReopen(state: TaskRoundState): boolean {
  return state === 'Complete' || state === 'Annulled'
}
