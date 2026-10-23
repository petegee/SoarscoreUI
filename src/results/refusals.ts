// Score reads the engine refuses by design (integrators guide §7.10;
// results-and-standings.md D5). Each is a state the
// competition is in until an organiser acts, not a failure: viewers are told
// what the results are waiting on, organisers what to do. The UI branches on
// the code, never on the text.

import { isApiError } from '../api/errors'

export interface ScoreRefusal {
  title: string
  /** What everyone is told. */
  waiting: string
  /** What an organiser can do about it. */
  fix: string
  /** The engine's own words, which name the pilot or task-round, for organisers. */
  detail: string | undefined
}

const REFUSALS: Record<string, Omit<ScoreRefusal, 'detail'>> = {
  'score.reflightRequiresRuling': {
    title: 'Waiting on a ruling',
    waiting:
      "A pilot has a reflight, and the rules leave it to the organiser to say which score counts. Results show again once they've ruled.",
    fix: 'Record a reflight ruling for the task-round: whether the reflight replaces the first score, or the better of the two counts.',
  },
  'score.reflightShapeUnsupported': {
    title: 'Waiting on the organiser',
    waiting:
      'A pilot has more entries in one task-round than SoarScore can score. Results show again once the organiser has sorted it out.',
    fix: "Look at the task-round's entries for that pilot and annul the one that shouldn't be there.",
  },
  'score.reflightDestinationUnresolved': {
    title: 'Waiting on the organiser',
    waiting:
      "A make-up flight names a round it can't count for. Results show again once the organiser has corrected it.",
    fix: 'Correct the make-up entry so it counts for an earlier round of the same phase.',
  },
  'score.reflightDestinationConflict': {
    title: 'Waiting on the organiser',
    waiting: 'Two make-up flights claim the same round. Results show again once the organiser has corrected them.',
    fix: 'Correct the make-up entries so each counts for a different round.',
  },
  'score.zeroEffectUnanchored': {
    title: 'Waiting on the organiser',
    waiting:
      "A penalty that zeroes a score doesn't say which task-round it applies to. Results show again once the organiser has corrected it.",
    fix: 'Record the penalty again with its task-round.',
  },
  'scoreTaskRound.parameterUnbound': {
    title: 'Not set up yet',
    waiting: 'The competition is not fully set up yet. Results show once the organiser has finished setting it up.',
    fix: 'Bind a value for the missing parameter in Organise, then results show again.',
  },
}

/** The refusal, when `error` is a score read refused by design. */
export function scoreRefusal(error: unknown): ScoreRefusal | undefined {
  if (!isApiError(error)) return undefined
  // Own keys only: a code such as 'constructor' must not match Object's prototype.
  const listed = Object.hasOwn(REFUSALS, error.code) ? REFUSALS[error.code] : undefined
  if (listed) return { ...listed, detail: error.detail }
  if (!error.code.startsWith('score.') && !error.code.startsWith('scoreTaskRound.')) return undefined
  const known = {
    title: 'Waiting on the organiser',
    waiting: "SoarScore can't work out these results until the organiser has looked at something.",
    fix: `SoarScore refused to score this (${error.code}).`,
  }
  return { ...known, detail: error.detail }
}
