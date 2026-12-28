// Recording a dummy's flight (fill-open-dummy.md WI-4): `open-entry` with
// `dummyLabel` for a flyer from outside the group, then the usual flight and
// measurement; the engine's refusals shown in words (law 5, law 6).

import { screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { DURATION_METRICS, FakeEngine, type FakeCompetition, type FakePerson } from '../test/fakeEngine'
import { createEngineClient } from '../api/client'
import { isApiError } from '../api/errors'
import { emptyJournal, saveFlights, type SaveTarget } from './capture'
import { draftKey } from './draft'
import { explainCaptureFailure } from './explainCapture'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
const kiri: FakePerson = { id: 'p-kiri', name: 'Kiri', email: 'kiri@example.org', roles: [] }
const mere: FakePerson = { id: 'p-mere', name: 'Mere', email: 'mere@example.org', roles: [] }

const field = () =>
  [tama, aroha, kiri, mere].map((person, i) => ({
    id: `k-${person.name.toLowerCase()}`,
    personId: person.id,
    number: i + 1,
    withdrawnAt: null as string | null,
  }))

function engine(competition: Partial<FakeCompetition> = {}) {
  const fake = new FakeEngine(pete, {
    people: [tama, aroha, kiri, mere],
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: field(),
        phase: {
          status: 'accepted',
          rounds: [
            {
              taskRef: 'F5J',
              groups: [
                ['k-tama', 'k-aroha'],
                ['k-kiri', 'k-mere'],
              ],
            },
          ],
        },
        classPhase: {
          tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS }],
          rounds: { kind: 'FixedSequence', maxRounds: 20 },
        },
        dummySetting: 'Open',
        dummySlots: [{ label: 'Dummy 1' }],
        ...competition,
      },
    ],
  })
  // Tama has flown their own group already: the dummy is their second Original here.
  fake.firstCompetition.entries!.push({
    id: 'e-own',
    round: 1,
    groupId: 'g-1-1',
    competitorId: 'k-tama',
    role: 'Original',
    flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 300 } } }],
  })
  return fake
}

const page = '/competitions/c-1/score/0/1/1/dummy/g-1-2/Dummy%201'
const commands = (fake: FakeEngine) =>
  fake.calls.filter((c) => c.method === 'POST' && c.path !== '/link-sign-in').map((c) => [c.path, c.body])

describe('recording an Open dummy', () => {
  it('asks who flew it, from outside the group, then records the flight with the dummy label', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: page })

    const select = await screen.findByRole('combobox', { name: 'Who flew it' })
    // The group's own pilots (Kiri, Mere) can't fly their dummy.
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choose a pilot…', 'Tama', 'Aroha'])
    await user.selectOptions(select, 'Tama')

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await user.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await user.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '30')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByRole('status', { name: 'Saved' })
    expect(commands(fake)[0]).toEqual([
      '/open-entry',
      {
        competitionRef: { value: 'c-1' },
        phaseOrdinal: 0,
        roundOrdinal: 1,
        taskRoundOrdinal: 1,
        groupRef: { value: 'g-1-2' },
        competitorRef: { value: 'k-tama' },
        dummyLabel: 'Dummy 1',
      },
    ])
    expect(commands(fake).map(([path]) => path)).toEqual(['/open-entry', '/open-flight', '/capture-measurement'])
  }, 20_000)

  it('goes straight to the form for a Drawn dummy, whose flyer is fixed', async () => {
    const fake = engine({ dummySetting: 'Drawn', dummySlots: [{ label: 'Dummy 1', flyer: { value: 'k-aroha' } }] })
    renderApp({ respond: fake.respond, path: page })

    expect(await screen.findByText(/Aroha flies this dummy/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Who flew it' })).not.toBeInTheDocument()
    expect(await screen.findByRole('group', { name: 'Flight 1' })).toBeInTheDocument()
  })

  it('shows only the competition’s name on a phone above its form (score-form-save-reach.md WI-1)', async () => {
    renderApp({ respond: engine().respond, path: page })
    const name = await screen.findByRole('heading', { level: 1, name: 'Club day' })
    await waitFor(() => expect(name.nextElementSibling).toHaveClass('mantine-visible-from-sm'))
  })

  it('says a dummy that does not exist is not found', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/score/0/1/1/dummy/g-1-2/Nobody' })
    expect(await screen.findByRole('heading', { name: 'Dummy not found' })).toBeInTheDocument()
  })

  it('offers it on a closed task-round only as a refusal in words, never opening an entry', async () => {
    const fake = engine()
    fake.firstCompetition.phase!.rounds[0]!.state = 'Complete'
    renderApp({ respond: fake.respond, path: page })

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Who flew it' }), 'Aroha')
    expect(await screen.findByText(/completed or annulled/)).toBeInTheDocument()
    expect(commands(fake)).toEqual([])
  })
})

describe('the capture composite for a dummy', () => {
  const target: SaveTarget = {
    competitionId: 'c-1',
    phaseOrdinal: 0,
    roundOrdinal: 1,
    taskRoundOrdinal: 1,
    groupId: 'g-1-2',
    competitorId: 'k-tama',
    dummyLabel: 'Dummy 1',
  }
  const client = (fake: FakeEngine) =>
    createEngineClient({
      baseUrl: 'https://engine.test',
      getToken: () => Promise.resolve('token-1'),
      fetch: async (input, init) => fake.respond(new Request(input, init)),
    })

  it('does not adopt a dummy already flown: the refusal is thrown to be shown', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
      id: 'e-dummy',
      round: 1,
      groupId: 'g-1-2',
      competitorId: 'k-aroha',
      dummyLabel: 'Dummy 1',
      role: 'Original',
      flights: [],
    })
    const error = await saveFlights(client(fake), target, [], emptyJournal(), () => undefined).catch((e: unknown) => e)
    expect(isApiError(error, 'openEntry.dummyAlreadyFlown')).toBe(true)
    expect(explainCaptureFailure(error)).toMatch(/already been flown/)
  })

  it('refuses a flyer drawn in the group, in words', async () => {
    const error = await saveFlights(
      client(engine()),
      { ...target, competitorId: 'k-kiri' },
      [],
      emptyJournal(),
      () => undefined,
    ).catch((e: unknown) => e)
    expect(isApiError(error, 'openEntry.dummyFlownByGroupMember')).toBe(true)
    expect(explainCaptureFailure(error)).toMatch(/outside the group/)
  })

  it('keeps a dummy’s draft apart from the same pilot’s own and from another dummy’s', () => {
    expect(draftKey(target, 'k-tama', undefined, 'Dummy 1')).not.toBe(draftKey(target, 'k-tama'))
    expect(draftKey(target, 'k-tama', undefined, 'Dummy 1')).not.toBe(draftKey(target, 'k-tama', undefined, 'Dummy 2'))
  })
})
