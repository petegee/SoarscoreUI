// The Prepare section's sub-pages, as plain data
// (director-prepare-and-draw.md WI-1). Kept inside the lazy Prepare chunk
// (only PrepareLayout imports it), so the first-load shell never pulls the
// Organise area in — the same pattern as src/shell/directorPages.ts, which
// the director sidebar renders from.

/** The pages of a competition's Prepare section, in the order they're offered. */
export const PREPARE_PAGES = [
  { to: '/competitions/$competitionId/organise', path: 'organise', label: 'Details & settings' },
  { to: '/competitions/$competitionId/organise/field', path: 'organise/field', label: 'Field' },
  { to: '/competitions/$competitionId/organise/teams', path: 'organise/teams', label: 'Teams & protection groups' },
] as const
