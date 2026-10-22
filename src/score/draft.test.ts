import { afterEach, describe, expect, it } from 'vitest'
import { emptyJournal } from './capture'
import { clearAllDrafts, countDrafts, DRAFT_LIFETIME_MS, pruneDrafts } from '../drafts/store'
import { draftKey, loadDraft, saveDraft, type Draft } from './draft'

const ref = { competitionId: 'c-1', phaseOrdinal: 0, roundOrdinal: 1, taskRoundOrdinal: 1 }
const key = draftKey(ref, 'k-tama')
const other = draftKey(ref, 'k-aroha')
const draft: Draft = {
  rows: [{ key: 'r1', sequence: '1', existing: false, metrics: ['flightTime'], values: { flightTime: '7' } }],
  journal: { ...emptyJournal(), sent: { '1:flightTime': '{"value":{"kind":"Number","number":420}}' } },
  amend: { sequence: '1', metric: 'flightTime', value: '8', reason: 'misread', by: 'Pete' },
}
const t0 = Date.UTC(2026, 9, 22, 9)

afterEach(() => {
  window.localStorage.clear()
  // Someone signing in lifts the stop that signing out puts on writes.
  pruneDrafts('p-pete')
})

describe('capture drafts', () => {
  it('gives a draft back to the person who saved it', () => {
    saveDraft(key, draft, 'p-pete', t0)
    expect(loadDraft(key, 'p-pete', t0 + 60_000)).toEqual(draft)
  })

  it("discards someone else's draft rather than show it", () => {
    saveDraft(key, draft, 'p-pete', t0)
    expect(loadDraft(key, 'p-rangi', t0)).toBeUndefined()
    expect(window.localStorage.getItem(key)).toBeNull()
    expect(loadDraft(key, 'p-pete', t0)).toBeUndefined()
  })

  it('keeps a draft for a week after its last save, and no longer', () => {
    saveDraft(key, draft, 'p-pete', t0)
    expect(loadDraft(key, 'p-pete', t0 + DRAFT_LIFETIME_MS - 1)).toEqual(draft)
    expect(loadDraft(key, 'p-pete', t0 + DRAFT_LIFETIME_MS)).toBeUndefined()
    expect(window.localStorage.getItem(key)).toBeNull()
  })

  it('gives a draft written before drafts had owners to the first person to read it', () => {
    window.localStorage.setItem(key, JSON.stringify(draft))
    expect(loadDraft(key, 'p-pete', t0)).toEqual(draft)
    expect(loadDraft(key, 'p-rangi', t0)).toBeUndefined()
  })

  it('discards what is not a draft at all', () => {
    window.localStorage.setItem(key, '{not json')
    expect(loadDraft(key, 'p-pete', t0)).toBeUndefined()
    const badJournals = [{ ...draft.journal, sent: [] }, { ...draft.journal, captured: { a: 1 } }, { opened: [] }]
    for (const journal of badJournals) {
      saveDraft(key, { ...draft, journal } as unknown as Draft, 'p-pete', t0)
      expect(loadDraft(key, 'p-pete', t0)).toBeUndefined()
      expect(window.localStorage.getItem(key)).toBeNull()
    }
  })

  it("prunes, for the person signing in, other people's and expired drafts, and adopts unowned ones", () => {
    const old = draftKey(ref, 'k-kiri')
    const legacy = draftKey(ref, 'k-mere')
    saveDraft(key, draft, 'p-pete', t0)
    saveDraft(other, draft, 'p-rangi', t0)
    saveDraft(old, draft, 'p-pete', t0 - DRAFT_LIFETIME_MS)
    window.localStorage.setItem(legacy, JSON.stringify(draft))
    window.localStorage.setItem('soarscore-ui:unrelated', 'kept')

    pruneDrafts('p-pete', t0)

    expect(loadDraft(key, 'p-pete', t0)).toEqual(draft)
    expect([other, old].map((k) => window.localStorage.getItem(k))).toEqual([null, null])
    expect(JSON.parse(window.localStorage.getItem(legacy)!)).toEqual({ owner: 'p-pete', savedAt: t0, draft })
    expect(window.localStorage.getItem('soarscore-ui:unrelated')).toBe('kept')
  })

  it('prunes only expired drafts while no one is known, keeping unowned ones for whoever signs in', () => {
    const legacy = draftKey(ref, 'k-mere')
    saveDraft(key, draft, 'p-pete', t0)
    saveDraft(other, draft, 'p-rangi', t0 - DRAFT_LIFETIME_MS)
    window.localStorage.setItem(legacy, JSON.stringify(draft))

    pruneDrafts(undefined, t0)

    expect(loadDraft(key, 'p-pete', t0)).toEqual(draft)
    expect(window.localStorage.getItem(other)).toBeNull()
    expect(JSON.parse(window.localStorage.getItem(legacy)!)).toEqual(draft)
  })

  it("clears everyone's drafts, and nothing else, at sign-out", () => {
    saveDraft(key, draft, 'p-pete', t0)
    saveDraft(other, draft, 'p-rangi', t0)
    window.localStorage.setItem('soarscore-ui:unrelated', 'kept')

    expect(countDrafts()).toBe(2)

    clearAllDrafts()

    expect([key, other].map((k) => window.localStorage.getItem(k))).toEqual([null, null])
    expect(window.localStorage.getItem('soarscore-ui:unrelated')).toBe('kept')
    expect(countDrafts()).toBe(0)
  })

  it('writes no draft after sign-out until someone signs in again', () => {
    clearAllDrafts()
    saveDraft(key, draft, 'p-pete', t0)
    expect(window.localStorage.getItem(key)).toBeNull()

    pruneDrafts('p-pete', t0)
    saveDraft(key, draft, 'p-pete', t0)
    expect(loadDraft(key, 'p-pete', t0)).toEqual(draft)
  })
})
