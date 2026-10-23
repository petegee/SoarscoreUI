// Competition dates, as the engine writes them (YYYY-MM-DD, a calendar date
// with no time zone). They are read and shown as local calendar dates, so a
// competition never shifts a day in a browser west of UTC.

import type { CompetitionSummary } from '../shell/access'

export type When = 'today' | 'upcoming' | 'past'

/** Today, in the browser's own time zone, written the engine's way. */
export function localToday(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function whenIs(competition: CompetitionSummary, today: string): When {
  if (competition.endDate < today) return 'past'
  if (competition.startDate > today) return 'upcoming'
  return 'today'
}

/**
 * Chronologically by start date, newest first; ties break by end date, then
 * name. Nothing is hidden or grouped.
 */
export function orderCompetitions(competitions: readonly CompetitionSummary[]): CompetitionSummary[] {
  return [...competitions].sort((a, b) => {
    const byStart = b.startDate.localeCompare(a.startDate)
    if (byStart !== 0) return byStart
    const byEnd = b.endDate.localeCompare(a.endDate)
    if (byEnd !== 0) return byEnd
    return a.name.localeCompare(b.name)
  })
}

/** The competition's dates in words, as one day or a range: "Sat 3 – Sun 4 Oct 2026". */
export function formatDates(startDate: string, endDate: string, locale?: string): string {
  const format = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return startDate === endDate
    ? format.format(calendarDate(startDate))
    : format.formatRange(calendarDate(startDate), calendarDate(endDate))
}

function calendarDate(date: string): Date {
  // A malformed date has missing parts: NaN makes it an Invalid Date, as before.
  const [year = NaN, month = NaN, day = NaN] = date.split('-').map(Number)
  return new Date(year, month - 1, day)
}
