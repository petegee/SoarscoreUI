// The director's navigation, as plain data (director-shell-run-the-day.md
// WI-1). Kept here, importing no lazy chunk, so the first-load shell doesn't
// pull the Organise area in. The sidebar (Shell.tsx) renders these; the pages
// themselves no longer carry a tab row.

/** The pages of a competition's director shell, in the order they're offered. */
export const DIRECTOR_SECTIONS = [
  { to: '/competitions/$competitionId/organise', path: 'organise', label: 'Prepare' },
  { to: '/competitions/$competitionId/organise/draw', path: 'organise/draw', label: 'Draw' },
  { to: '/competitions/$competitionId/organise/day', path: 'organise/day', label: 'Run the day' },
  { to: '/competitions/$competitionId/organise/cards', path: 'organise/cards', label: 'Score cards' },
  { to: '/competitions/$competitionId/organise/close', path: 'organise/close', label: 'Close' },
  { to: '/competitions/$competitionId/organise/history', path: 'organise/history', label: 'History' },
] as const

/** The competition's shared areas, below its own pages. */
export const DIRECTOR_AREAS = [
  { to: '/competitions/$competitionId/score', path: 'score', label: 'Enter scores' },
  { to: '/competitions/$competitionId/results', path: 'results', label: 'Results' },
] as const

/**
 * The pages that aren't tied to one competition: the list, pilot groups and
 * people. All but the list are the organiser's (`organise/`).
 * `exact` marks a page current only on its own URL, so "Competitions" doesn't
 * read as current on a competition's own pages (they prefix it).
 */
export const GLOBAL_PAGES = [
  { to: '/competitions', path: 'competitions', label: 'Competitions', exact: true },
  { to: '/organise/pilot-groups', path: 'organise/pilot-groups', label: 'Pilot groups', exact: false },
  { to: '/organise/people', path: 'organise/people', label: 'People', exact: false },
] as const
