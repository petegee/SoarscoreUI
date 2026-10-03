// Unsaved capture input, kept in the browser so a reload or a failed save
// loses nothing (kanban/in-progress/score-capture.md WI-7;
// docs/architecture.md §7). One draft per competition, task-round and pilot.
// It is a convenience: storage that is missing, full or blocked never stops
// the form working, and the engine stays the source of truth (law 7).

import type { FlightRow, Journal, TaskDefinition, TaskRoundRef } from './capture'

export interface AmendDraft {
  sequence: string
  metric: string
  value: string
  reason: string
  by: string
}

export const blankAmend = (task: TaskDefinition): AmendDraft => ({
  sequence: '',
  metric: task.metrics[0]?.name ?? '',
  value: '',
  reason: '',
  by: '',
})

export interface Draft {
  rows: FlightRow[]
  journal: Journal
  amend?: AmendDraft
}

const PREFIX = 'soarscore.capture.v1'

export function draftKey(ref: TaskRoundRef, competitorId: string): string {
  return [PREFIX, ref.competitionId, ref.phaseOrdinal, ref.roundOrdinal, ref.taskRoundOrdinal, competitorId].join(':')
}

export function loadDraft(key: string): Draft | undefined {
  try {
    const text = window.localStorage.getItem(key)
    if (!text) return undefined
    const draft = JSON.parse(text) as Draft
    return Array.isArray(draft.rows) && draft.journal ? draft : undefined
  } catch {
    return undefined
  }
}

export function saveDraft(key: string, draft: Draft): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(draft))
  } catch {
    // Private mode or a full store: the form still works, just without a net.
  }
}

export function clearDraft(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // As above.
  }
}
