// A device's own display preferences (competitor-shell.md WI-3). These are
// device state, not server state (law 7): they remember how this phone shows
// things, never a copy of what SoarScore holds. Storage can be unavailable or
// throw (private modes, blocked site data), so nothing here throws: a refused
// read is "nothing remembered", a refused write is "not remembered".

const KEY = 'soarscore-ui:competition'

/** The competition this device last chose among today's, if the storage keeps it. */
export function rememberedCompetition(): string | undefined {
  return read(() => localStorage.getItem(KEY)) ?? undefined
}

/** Remembers the competition this device chose, for next time. Never throws. */
export function rememberCompetition(competitionId: string): void {
  attempt(() => localStorage.setItem(KEY, competitionId))
}

function attempt(write: () => void): void {
  try {
    write()
  } catch {
    // ignored: no preference is kept, which is always acceptable
  }
}

function read<T>(get: () => T): T | undefined {
  try {
    return get()
  } catch {
    return undefined
  }
}
