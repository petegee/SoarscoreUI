import { describe, expect, it } from 'vitest'
import type { CompetitionSummary } from '../shell/access'
import { formatDates, localToday, orderCompetitions, whenIs } from './dates'

function competition(name: string, startDate: string, endDate = startDate): CompetitionSummary {
  return {
    id: { value: name },
    name,
    location: 'Taupō',
    startDate,
    endDate,
    className: 'F5J',
    classContentHash: 'hash',
    state: 'created',
    capturePolicy: null,
  }
}

const today = '2026-10-03'

describe('competition dates', () => {
  it("writes today's local date the engine's way", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })

  it('places a competition as today, upcoming or past, counting both end days', () => {
    expect(whenIs(competition('a', '2026-10-02', '2026-10-03'), today)).toBe('today')
    expect(whenIs(competition('b', '2026-10-03', '2026-10-04'), today)).toBe('today')
    expect(whenIs(competition('c', '2026-10-10'), today)).toBe('upcoming')
    expect(whenIs(competition('d', '2026-09-30', '2026-10-02'), today)).toBe('past')
  })

  it("orders today's first, then upcoming soonest first, then past latest first", () => {
    const ordered = orderCompetitions(
      [
        competition('past-early', '2026-08-01'),
        competition('upcoming-late', '2026-12-01'),
        competition('today', '2026-10-03'),
        competition('past-late', '2026-09-20'),
        competition('upcoming-soon', '2026-10-10'),
      ],
      today,
    )

    expect(ordered.map((c) => c.name)).toEqual([
      'today',
      'upcoming-soon',
      'upcoming-late',
      'past-late',
      'past-early',
    ])
  })

  it('writes one day, or a range, as calendar dates in any time zone', () => {
    // ICU puts thin spaces around the range dash.
    const plain = (text: string) => text.replace(/\s/g, ' ')

    expect(plain(formatDates('2026-10-03', '2026-10-03', 'en-NZ'))).toBe('Sat, 3 Oct 2026')
    expect(plain(formatDates('2026-10-03', '2026-10-04', 'en-NZ'))).toBe('Sat, 3 – Sun, 4 Oct 2026')
  })
})
