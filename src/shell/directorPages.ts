// The director's navigation, as plain data (director-shell-run-the-day.md
// WI-1). Kept here, importing no lazy chunk, so the first-load shell doesn't
// pull the Organise area in. The sidebar (Shell.tsx) renders these; the pages
// themselves no longer carry a tab row.

/**
 * A competition's one menu for its organiser, grouped by when each page is
 * used (organiser-single-menu.md WI-1). The "Set up" pages are in the order
 * their next-step links follow.
 */
export const DIRECTOR_GROUPS = [
  {
    label: 'Set up',
    pages: [
      { to: '/competitions/$competitionId/organise', path: 'organise', label: 'Details & settings' },
      { to: '/competitions/$competitionId/organise/field', path: 'organise/field', label: 'Field' },
      { to: '/competitions/$competitionId/organise/teams', path: 'organise/teams', label: 'Teams & protection groups' },
      { to: '/competitions/$competitionId/organise/draw', path: 'organise/draw', label: 'Draw' },
      { to: '/competitions/$competitionId/organise/cards', path: 'organise/cards', label: 'Score cards' },
    ],
  },
  {
    label: 'Run',
    pages: [
      { to: '/competitions/$competitionId/organise/day', path: 'organise/day', label: 'Run the day' },
      { to: '/competitions/$competitionId/score', path: 'score', label: 'Enter scores' },
      { to: '/competitions/$competitionId/organise/close', path: 'organise/close', label: 'Close' },
    ],
  },
  {
    label: 'Records',
    pages: [
      { to: '/competitions/$competitionId/results', path: 'results', label: 'Results' },
      { to: '/competitions/$competitionId/organise/history', path: 'organise/history', label: 'History' },
    ],
  },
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
