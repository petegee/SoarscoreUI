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
 * Today's competitions first, then upcoming ones soonest first, then past ones
 * latest first. Most people want today's, so it leads (docs/architecture.md
 * §4, scorer flow). Nothing is hidden.
 */
export function orderCompetitions(
  competitions: readonly CompetitionSummary[],
  today: string,
): CompetitionSummary[] {
  const rank: Record<When, number> = { today: 0, upcoming: 1, past: 2 }
  return [...competitions].sort((a, b) => {
    const byWhen = rank[whenIs(a, today)] - rank[whenIs(b, today)]
    if (byWhen !== 0) return byWhen
    return whenIs(a, today) === 'past'
      ? b.endDate.localeCompare(a.endDate)
      : a.startDate.localeCompare(b.startDate)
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
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day)
}
