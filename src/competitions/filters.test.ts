import { describe, expect, it } from 'vitest'
import type { CompetitionSummary } from '../shell/access'
import { classOptions, filterCompetitions, filtersActive, NO_FILTERS } from './filters'

function competition(name: string, overrides: Partial<CompetitionSummary> = {}): CompetitionSummary {
  return {
    id: { value: name },
    name,
    location: 'Taupō',
    startDate: '2026-10-03',
    endDate: '2026-10-03',
    className: 'F5J',
    classContentHash: 'hash',
    state: 'created',
    capturePolicy: null,
    organiserRef: null,
    ...overrides,
  }
}

const list = [
  competition('past-spanning', {
    location: 'Ōhakune',
    startDate: '2026-08-01',
    endDate: '2026-11-01',
    className: 'F3K',
  }),
  competition('august', { location: 'Wellington', startDate: '2026-08-01', endDate: '2026-08-02', className: 'F5J' }),
  competition('october', { startDate: '2026-10-03', endDate: '2026-10-04' }),
  competition('december', { startDate: '2026-12-01', endDate: '2026-12-02', className: 'F3K' }),
]

describe('competition filters', () => {
  it('keeps everything when nothing is asked for', () => {
    expect(filterCompetitions(list, NO_FILTERS)).toHaveLength(4)
    expect(filtersActive(NO_FILTERS)).toBe(false)
  })

  it('matches part of the location, ignoring case', () => {
    expect(filtersActive({ ...NO_FILTERS, location: '  WELL ' })).toBe(true)
    expect(filterCompetitions(list, { ...NO_FILTERS, location: 'wellington' }).map((c) => c.name)).toEqual(['august'])
    expect(filterCompetitions(list, { ...NO_FILTERS, location: 'Ōhakune' }).map((c) => c.name)).toEqual([
      'past-spanning',
    ])
  })

  it('matches the class exactly', () => {
    expect(filterCompetitions(list, { ...NO_FILTERS, className: 'F3K' }).map((c) => c.name)).toEqual([
      'past-spanning',
      'december',
    ])
    expect(filterCompetitions(list, { ...NO_FILTERS, className: 'f5j' })).toEqual([])
  })

  it('keeps competitions overlapping the date range, open where unset', () => {
    const from = (from: string) => filterCompetitions(list, { ...NO_FILTERS, from }).map((c) => c.name)
    const to = (to: string) => filterCompetitions(list, { ...NO_FILTERS, to }).map((c) => c.name)

    // October 2–3: the spanning one is running, October's is on its last day,
    // December's hasn't started, August's is gone.
    expect(
      filterCompetitions(list, { ...NO_FILTERS, from: '2026-10-02', to: '2026-10-03' }).map((c) => c.name),
    ).toEqual(['past-spanning', 'october'])
    expect(from('2026-10-31')).toEqual(['past-spanning', 'december'])
    expect(to('2026-09-30')).toEqual(['past-spanning', 'august'])
  })

  it('lists the classes present, alphabetically, without repeats', () => {
    expect(classOptions(list)).toEqual(['F3K', 'F5J'])
  })

  it("keeps only the person's own competitions when asked for", () => {
    const organised = [
      competition('mine', { organiserRef: { value: 'P-Pete' } }),
      competition('historic', { organiserRef: null }),
      competition('someone-elses', { organiserRef: { value: 'p-someone-else' } }),
    ]
    const mine = { ...NO_FILTERS, organisedByMe: true }

    expect(filterCompetitions(organised, mine, 'p-pete').map((c) => c.name)).toEqual(['mine'])
    expect(filterCompetitions(organised, mine, undefined)).toEqual([])
    expect(filterCompetitions(organised, NO_FILTERS, 'p-pete')).toHaveLength(3)
  })
})
