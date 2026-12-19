// Unsaved capture input, kept in the browser so a reload or a failed save
// loses nothing (score-capture.md WI-7;
// docs/architecture.md §7). One draft per competition, task-round and pilot.
// It is a convenience: storage that is missing, full or blocked never stops
// the form working, and the engine stays the source of truth (law 7).
//
// Whose a draft is, how long it lasts and when it goes are decided in
// src/drafts/store.ts (engineering-rigour.md WI-2), the
// only place drafts touch browser storage. The save journal travels inside
// the draft, so it goes with it.

import { DRAFT_PREFIX, readDraft, removeDraft, writeDraft } from '../drafts/store'
import type { FlightRow } from './typed'
import type { Journal } from './capture'
import type { TaskDefinition, TaskRoundRef } from '../common/taskRounds'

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

/**
 * The draft for a pilot's form in a task-round. A reflight entry has its own,
 * named by its entry id, so the pilot's Original form and a reflight form on
 * the same page never share one (reflights.md WI-4).
 */
export function draftKey(ref: TaskRoundRef, competitorId: string, entryId?: string, dummyLabel?: string): string {
  return [
    DRAFT_PREFIX,
    ref.competitionId,
    ref.phaseOrdinal,
    ref.roundOrdinal,
    ref.taskRoundOrdinal,
    competitorId,
    ...(entryId ? [entryId] : []),
    ...(dummyLabel ? [`dummy=${dummyLabel}`] : []),
  ].join(':')
}

/** The person's draft under `key`, if it is theirs and fresh. */
export function loadDraft(key: string, owner: string, now = Date.now()): Draft | undefined {
  return readDraft(key, owner, isDraft, now)
}

export function saveDraft(key: string, draft: Draft, owner: string, now = Date.now()): void {
  writeDraft(key, draft, owner, now)
}

export function clearDraft(key: string): void {
  removeDraft(key)
}

/** Whether a stored value has a draft's shape: rows, and a journal of the right kinds. */
function isDraft(value: unknown): value is Draft {
  if (!isRecord(value) || !Array.isArray(value.rows) || !isRecord(value.journal)) return false
  const { entryId, opened, captured, sent } = value.journal
  return (
    (entryId === undefined || typeof entryId === 'string') &&
    Array.isArray(opened) &&
    isStrings(captured) &&
    isStrings(sent) &&
    (value.amend === undefined || isRecord(value.amend))
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStrings(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((v) => typeof v === 'string')
}
