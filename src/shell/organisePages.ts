// The pages of a competition's Organise area, in the order they're offered:
// as buttons on each page (src/organise/OrganiseNav.tsx) and under the
// competition in the side menu (Shell.tsx). Kept here so the side menu
// doesn't pull the lazy Organise chunk into the first load.

export const ORGANISE_PAGES = [
  { to: '/competitions/$competitionId/organise', path: 'organise', label: 'Setup' },
  { to: '/competitions/$competitionId/organise/draw', path: 'organise/draw', label: 'Draw' },
  { to: '/competitions/$competitionId/organise/day', path: 'organise/day', label: 'Day board' },
  { to: '/competitions/$competitionId/organise/history', path: 'organise/history', label: 'History' },
] as const
