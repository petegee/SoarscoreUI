// The fake's answers are typed against the engine's OpenAPI document
// (engineering-rigour.md WI-6). These lines prove the typing bites: each
// `@ts-expect-error` fails `tsc` (and so `npm run build`) if the shape it
// names were ever accepted.

import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { FakeEngine, ok, type FakePerson } from './fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }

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

// The fake now follows the engine's second-declaration rule
// (close-re-finalise.md WI-2): a tie-break outcome newer than the last
// declaration lets Finalise through, and the read carries both timestamps.
describe("the fake engine's finalise", () => {
  const finalisation = (): Schema<'Finalisation'> => ({
    scope: 'Competition',
    revision: 1,
    by: 'Pete',
    at: '2026-10-04T05:00:00Z',
    declaredResults: [],
  })

  const fakeWithFinalisation = () =>
    new FakeEngine(pete, {
      competitions: [
        {
          id: 'c-1',
          name: 'Club day',
          competitors: [
            { id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null },
            { id: 'k-aroha', personId: 'p-aroha', number: 2, withdrawnAt: null },
          ],
          phase: { status: 'accepted', rounds: [{ taskRef: 'F5J', groups: [['k-tama', 'k-aroha']] }] },
          finalisations: [finalisation()],
        },
      ],
    })

  const post = (fake: FakeEngine, path: string, body: unknown) =>
    fake.respond(
      new Request(`http://engine${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    )

  const declare = (fake: FakeEngine) =>
    post(fake, '/finalise-competition', { competitionRef: { value: 'c-1' }, by: 'Pete' })

  const recordOutcome = (fake: FakeEngine) =>
    post(fake, '/record-tie-break-outcome', {
      competitionRef: { value: 'c-1' },
      phaseOrdinal: 0,
      directive: { $kind: 'tiebreakFlyoff' },
      placings: [
        { competitorRef: { value: 'k-tama' }, placeInGroup: 1 },
        { competitorRef: { value: 'k-aroha' }, placeInGroup: 2 },
      ],
      reason: 'Aroha won the fly-off',
      by: 'Pete',
    })

  it('refuses a second declaration until a tie-break outcome is recorded', async () => {
    const fake = fakeWithFinalisation()
    const refused = await declare(fake)
    expect(refused.status).toBe(400)
    expect(await refused.json()).toMatchObject({ title: 'finalise.alreadyFinalised' })

    expect((await recordOutcome(fake)).status).toBe(200)
    expect((await declare(fake)).status).toBe(200)
  })

  it('emits the stamped outcome and the new revision on /competition', async () => {
    const fake = fakeWithFinalisation()
    await recordOutcome(fake)
    await declare(fake)

    const response = await fake.respond(new Request('http://engine/competition?Id=c-1'))
    const { competition } = (await response.json()) as { competition: Schema<'Competition'> }
    expect(competition.tieBreakOutcomes?.[0]?.at).toEqual(expect.any(String))
    expect(competition.finalisations?.map((f) => f.revision)).toEqual([1, 2])
  })
})
