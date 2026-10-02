import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { explainSignInFailure } from './explain'

describe('explainSignInFailure', () => {
  it.each([
    ['auth.signIn.emailNotVerified', 403, "isn't verified yet", 'signIn'],
    ['auth.signIn.emailRequired', 400, "didn't share an email address", 'signIn'],
    ['auth.signIn.explicitLinkRequired', 409, 'Ask an organiser to link', 'retry'],
    ['auth.signIn.identityLookupFailed', 502, 'Try again in a minute', 'retry'],
    ['auth.notAuthenticated', 401, 'Your sign-in has expired', 'signIn'],
    ['network.unreachable', 0, "can't be reached", 'retry'],
    ['person.somethingNew', 400, 'refused the sign-in (person.somethingNew)', 'retry'],
  ])('explains %s', (code, status, message, remedy) => {
    const explanation = explainSignInFailure(new ApiError(status, code))

    expect(explanation.message).toContain(message)
    expect(explanation.remedy).toBe(remedy)
  })

  it('reads an expired identity-provider session as expired', () => {
    const sdkError = Object.assign(new Error('Missing Refresh Token'), {
      error: 'missing_refresh_token',
    })

    expect(explainSignInFailure(sdkError)).toEqual({
      message: 'Your sign-in has expired. Sign in again.',
      remedy: 'signIn',
    })
  })

  it("passes on the identity provider's own reason otherwise", () => {
    expect(explainSignInFailure(new Error('user is blocked'))).toEqual({
      message: 'The sign-in service refused: user is blocked',
      remedy: 'signIn',
    })
  })
})
