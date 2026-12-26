import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { isOrganisedBy } from './myCompetitions'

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

describe('isOrganisedBy (my-competitions-by-default.md WI-1)', () => {
  it('matches the organiser, ignoring case', () => {
    expect(isOrganisedBy(summary('c-org', 'P-Pete'), 'p-pete')).toBe(true)
    expect(isOrganisedBy(summary('c-other', 'p-someone'), 'p-pete')).toBe(false)
  })

  it('matches nothing when either side is unknown', () => {
    expect(isOrganisedBy(summary('c-historic', null), 'p-pete')).toBe(false)
    expect(isOrganisedBy(summary('c-org', 'p-pete'), undefined)).toBe(false)
    expect(isOrganisedBy(summary('c-historic', null), undefined)).toBe(false)
  })
})
