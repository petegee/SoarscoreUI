// How every score the engine sends is shown (kanban/in-progress/results-and-standings.md
// D1, owner 2026-10-04): at most 2 decimals, never padded, no thousands
// separator. Display only: the engine's value is never changed, and placings
// and comparisons stay the engine's (law 3). The same rule for every class
// (law 4).

const SCORE = new Intl.NumberFormat('en-NZ', {
  maximumFractionDigits: 2,
  useGrouping: false,
})

/** An engine score, total or term as people read it: 1979.1873… reads "1979.19". */
export function formatScore(value: number): string {
  const text = SCORE.format(value)
  // A small negative value rounds to nothing: it reads "0", never "-0".
  return text === '-0' ? '0' : text
}
