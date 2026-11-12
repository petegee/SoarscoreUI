import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { isMine } from './myCompetitions'

type Summary = Schema<'CompetitionSummary'>

function summary(id: string, organiserRef: string | null): Summary {
  return {
    id: { value: id },
    name: id,
    location: 'Taupō',
    startDate: '2026-11-12',
    endDate: '2026-11-12',
    className: 'F5J',
    classContentHash: 'hash',
    state: 'accepted',
    capturePolicy: { mode: 'CompetitorsOnly', capturers: [] },
    organiserRef: organiserRef ? { value: organiserRef } : null,
  }
}

describe('isMine (competitor-refinements.md WI-1)', () => {
  const todaysOwn = new Set(['c-entered'])

  it('counts a competition the person organises', () => {
    expect(isMine(summary('c-org', 'p-pete'), 'p-pete', todaysOwn)).toBe(true)
  })

  it("counts today's competition the person is entered in", () => {
    expect(isMine(summary('c-entered', null), 'p-pete', todaysOwn)).toBe(true)
  })

  it('ignores case in the organiser id', () => {
    expect(isMine(summary('c-org', 'P-Pete'), 'p-pete', todaysOwn)).toBe(true)
  })

  it('keeps a competition that is neither', () => {
    expect(isMine(summary('c-other', 'p-someone'), 'p-pete', todaysOwn)).toBe(false)
  })

  it('with no person id, keeps only an entered-in competition', () => {
    expect(isMine(summary('c-org', 'p-pete'), undefined, todaysOwn)).toBe(false)
    expect(isMine(summary('c-entered', null), undefined, todaysOwn)).toBe(true)
  })
})
