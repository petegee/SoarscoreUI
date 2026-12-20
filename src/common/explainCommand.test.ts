import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { explainCommandFailure } from './explainCommand'

describe('explainCommandFailure: per-round parameter refusals', () => {
  it.each([
    [
      'competition.parameter.roundScopeIncomplete',
      'A value for one round needs both its phase and its round. Look again, then try again.',
    ],
    [
      'competition.parameter.roundScopeNotPermitted',
      'This value is not chosen per round, so it cannot be set for one round.',
    ],
    ['competition.parameter.roundNotFound', 'That round has not been drawn. Look again.'],
    [
      'competition.parameter.roundFrozen',
      'This round is complete or annulled, so its values can no longer be changed.',
    ],
    [
      'competition.parameter.roundInProgress',
      'Flights have already been opened in this round, so its values can no longer be changed.',
    ],
  ])('%s has plain words', (code, wording) => {
    expect(explainCommandFailure(new ApiError(400, code))).toBe(wording)
  })

  it("passes the engine's own explanation through for a task that does not use the value", () => {
    const error = new ApiError(
      400,
      'competition.parameter.notConsumedByTask',
      "Round 2's task 'A' does not consume 'workingTime'.",
    )
    expect(explainCommandFailure(error)).toBe("Round 2's task 'A' does not consume 'workingTime'.")
  })
})

describe('explainCommandFailure: re-finalise (close-re-finalise.md WI-4)', () => {
  it('says why a second declaration was refused', () => {
    expect(explainCommandFailure(new ApiError(400, 'finalise.alreadyFinalised'))).toBe(
      'This competition has already been finalised, and there is no new tie-break outcome to declare since the last finalisation. Look again for the declared results.',
    )
  })
})

describe('explainCommandFailure: finalising below the class minimum (finalise-below-minimum.md WI-2)', () => {
  it('shows the engine’s count when a minimum is unmet, and its own words otherwise', () => {
    const detail = 'Phase 0: 3 round(s) flown to a result, but the class requires 4.'
    expect(explainCommandFailure(new ApiError(400, 'finalise.notEnoughRounds', detail))).toBe(detail)
    expect(explainCommandFailure(new ApiError(400, 'finalise.notEnoughRounds'))).toBe(
      'Rounds have not all been marked Complete, so the results cannot be declared yet.',
    )
    expect(explainCommandFailure(new ApiError(400, 'finalise.reasonNotNeeded'))).toBe(
      'Nothing is below the class minimum any more, so no reason is needed. Try declaring again.',
    )
  })
})
