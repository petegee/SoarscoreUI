// The fake's answers are typed against the engine's OpenAPI document
// (engineering-rigour.md WI-6). These lines prove the typing bites: each
// `@ts-expect-error` fails `tsc` (and so `npm run build`) if the shape it
// names were ever accepted.

import { describe, expect, it } from 'vitest'
import { ok } from './fakeEngine'

describe("the fake engine's answers", () => {
  it('are checked against the schema: no unknown field, no missing one, no unknown route', async () => {
    const me = { isAuthenticated: true, personId: { value: 'p-1' }, roles: [], name: 'Pete' }

    // @ts-expect-error a field CurrentUserView doesn't have, as a renamed one would be
    ok('GET /who-am-i', { ...me, signedIn: true })
    // @ts-expect-error a field CurrentUserView requires, missing, as a removed one would be
    ok('GET /who-am-i', { isAuthenticated: true, personId: null, roles: [] })
    // @ts-expect-error a route the engine doesn't serve
    ok('GET /no-such-query', {})

    const response = ok('GET /who-am-i', me)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(me)
  })
})
