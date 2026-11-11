// A place as people read it (competitor-draw-and-standings.md WI-7):
// "7th", "=2nd" for a shared place, "DSQ" unchanged, "No result yet" for none.
// Display only: the engine's placing is what it is; this only adds the ordinal
// suffix and spells the shared-places "=" the standings already carry. No
// arithmetic on scores, and `Intl.PluralRules.select` names the ordinal rule
// (11th, 21st, 22nd) rather than a hand-rolled modulus.

const ORDINAL = new Intl.PluralRules('en', { type: 'ordinal' })
const SUFFIX: Record<Intl.LDMLPluralRule, string> = {
  one: 'st',
  two: 'nd',
  few: 'rd',
  other: 'th',
  zero: 'th',
  many: 'th',
}

/** The engine's place as people read it: "7" → "7th", "=2" → "=2nd", "" → "No result yet". */
export function formatPlace(place: string): string {
  if (place === '') return 'No result yet'
  const shared = place.startsWith('=')
  const digits = shared ? place.slice(1) : place
  if (!/^\d+$/.test(digits)) return place
  const n = Number(digits)
  return `${shared ? '=' : ''}${n}${SUFFIX[ORDINAL.select(n)]}`
}
