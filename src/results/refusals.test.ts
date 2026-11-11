import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { scoreRefusal } from '../common/refusals'

describe('scoreRefusal', () => {
  it('knows a listed score refusal by its code', () => {
    expect(scoreRefusal(new ApiError(400, 'score.reflightRequiresRuling', 'Pilot 3'))).toMatchObject({
      title: 'Waiting on a ruling',
      detail: 'Pilot 3',
    })
  })

  // Regression (engineering-rigour.md WI-5): the table was looked up with
  // `in`, so a code naming one of Object's own members matched.
  it("doesn't take a code naming an Object member for a refusal", () => {
    expect(scoreRefusal(new ApiError(400, 'constructor'))).toBeUndefined()
    expect(scoreRefusal(new ApiError(400, 'toString'))).toBeUndefined()
  })
})
