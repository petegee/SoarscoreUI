import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import {
  FakeEngine,
  TASK_CATALOGUE,
  type FakeCompetition,
  type FakePerson,
  type FakePhase,
} from '../test/fakeEngine'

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

const accepted = (taskRef = 'F5J'): FakePhase => ({
  status: 'accepted',
  rounds: [
    { taskRef, groups: [['k-tama', 'k-aroha'], ['k-kiri', 'k-mere']] },
    { taskRef, groups: [['k-aroha', 'k-kiri'], ['k-mere', 'k-tama']] },
  ],
})

function engine(competition: Partial<FakeCompetition> = {}, me: FakePerson = pete) {
  return new FakeEngine(me, {
    people: [pete, tama, aroha, kiri, mere].filter((p) => p.id !== me.id),
    competitions: [{ id: 'c-1', name: 'Club day', competitors: field(), phase: accepted(), ...competition }],
  })
}

const home = '/competitions/c-1/score'
const round1 = '/competitions/c-1/score/0/1/1'
const tamaR1 = '/competitions/c-1/score/0/1/1/k-tama'

const captures = (fake: FakeEngine) =>
  fake.calls.filter((c) => c.method === 'POST' && c.path !== '/link-sign-in').map((c) => [c.path, c.body])

afterEach(() => {
  window.localStorage.clear()
})

describe('choosing the task-round', () => {
  it('lists every task-round with how many pilots are still unrecorded', async () => {
    const fake = engine()
    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
    })
    fake.competitions[0].phase!.rounds[1].state = 'Complete'
    renderApp({ respond: fake.respond, path: home })

    const nav = within(await screen.findByRole('navigation', { name: 'Task-rounds' }))
    const r1 = await nav.findByRole('link', { name: /Round 1 · Thermal duration/ })
    await waitFor(() => expect(r1).toHaveTextContent('3 of 4 not recorded'))
    expect(r1).toHaveTextContent('1 missing values')
    const r2 = nav.getByRole('link', { name: /Round 2 · Thermal duration/ })
    expect(r2).toHaveTextContent('Complete')
  })

  it('says the draw is pending rather than failing when it is not accepted', async () => {
    const fake = engine({ phase: { ...accepted(), status: 'drawn' } })
    renderApp({ respond: fake.respond, path: home })
    expect(await screen.findAllByText('Draw waiting to be accepted')).toHaveLength(2)
    expect(fake.calls.some((c) => c.path === '/task-round-recording')).toBe(false)
  })
})

describe('choosing the pilot', () => {
  it('flags who is unrecorded, who is missing values and who is withdrawn', async () => {
    const fake = engine()
    fake.competitions[0].competitors![3].withdrawnAt = '2026-10-03T01:00:00Z'
    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
    })
    renderApp({ respond: fake.respond, path: round1 })

    const group1 = within(await screen.findByRole('navigation', { name: 'Group 1' }))
    const tamaLink = group1.getByRole('link', { name: /#1 Tama/ })
    expect(tamaLink).toHaveTextContent('Missing values')
    expect(tamaLink).toHaveTextContent('Flight 1: landing distance')
    expect(group1.getByRole('link', { name: /#2 Aroha/ })).toHaveTextContent('Not recorded')
    const group2 = within(screen.getByRole('navigation', { name: 'Group 2' }))
    expect(group2.queryByRole('link', { name: /#4 Mere/ })).not.toBeInTheDocument()
    expect(group2.getByText('Withdrawn')).toBeInTheDocument()
  })
})

describe('recording a flight', () => {
  it('opens the entry, the flight and each typed metric, then shows the engine’s result', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '512.7')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '3')
    expect(flight.getByRole('textbox', { name: 'Overfly seconds (s)' })).toHaveAttribute(
      'placeholder',
      'Blank counts as 0',
    )
    expect(flight.getByRole('combobox', { name: 'Touched by competitor' })).toHaveValue('')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(captures(fake)).toEqual([
      [
        '/open-entry',
        {
          competitionRef: { value: 'c-1' },
          phaseOrdinal: 0,
          roundOrdinal: 1,
          taskRoundOrdinal: 1,
          groupRef: { value: 'g-1-1' },
          competitorRef: { value: 'k-tama' },
        },
      ],
      ['/open-flight', { entryRef: { value: 'e-100' }, sequence: 1 }],
      [
        '/capture-measurement',
        { entryRef: { value: 'e-100' }, flightSequence: 1, metric: 'flightTime', value: { kind: 'Number', number: 512.7 } },
      ],
      [
        '/capture-measurement',
        { entryRef: { value: 'e-100' }, flightSequence: 1, metric: 'landingDistance', value: { kind: 'Number', number: 3 } },
      ],
    ])
    const result = await screen.findByRole('region', { name: "SoarScore's result" })
    expect(result).toHaveTextContent('Score 1000 · before normalising in the group 515.7')
    expect(result).toHaveTextContent('Scored')
    expect(screen.getByRole('link', { name: 'Next pilot not recorded' })).toHaveAttribute(
      'href',
      '/competitions/c-1/score/0/1/1/k-aroha',
    )
  })

  it('sends a flag only when the scorer records one', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    expect(flight.getByRole('option', { name: 'Not recorded (counts as no)' })).toBeInTheDocument()
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '300')
    await userEvent.selectOptions(flight.getByRole('combobox', { name: 'Touched by competitor' }), 'Yes')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('SoarScore has it. Its result is below.')
    expect(fake.measurement('e-100', 1, 'touchedByCompetitor')).toEqual({ kind: 'Flag', flag: true })
    expect(fake.measurement('e-100', 1, 'overflySeconds')).toBeUndefined()
  })

  it('numbers flights as typed, never by their position', async () => {
    const fake = engine({ classPhase: TASK_CATALOGUE, phase: accepted('B') })
    renderApp({ respond: fake.respond, path: tamaR1 })

    // Next to last flight scores two flights, so two start ready.
    const first = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const second = within(screen.getByRole('group', { name: 'Flight 2' }))
    await userEvent.type(first.getByRole('textbox', { name: 'Flight time (s)' }), '45')
    await userEvent.clear(second.getByRole('textbox', { name: 'Flight number' }))
    await userEvent.type(second.getByRole('textbox', { name: 'Flight number' }), '3')
    await userEvent.type(second.getByRole('textbox', { name: 'Flight time (s)' }), '58')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('SoarScore has it. Its result is below.')
    expect(fake.calls.filter((c) => c.path === '/open-flight').map((c) => c.body)).toEqual([
      { entryRef: { value: 'e-100' }, sequence: 1 },
      { entryRef: { value: 'e-100' }, sequence: 3 },
    ])
  })

  it('checks what was typed before sending anything', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), 'ten')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Flight time must be a number.')).toBeInTheDocument()
    expect(captures(fake)).toEqual([])
  })

  it('offers only the missing values of a pilot already entered', async () => {
    const fake = engine()
    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
    })
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    expect(flight.queryByRole('textbox', { name: 'Flight time (s)' })).not.toBeInTheDocument()
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('SoarScore has it. Its result is below.')
    expect(captures(fake)).toEqual([
      [
        '/capture-measurement',
        { entryRef: { value: 'e-1' }, flightSequence: 1, metric: 'landingDistance', value: { kind: 'Number', number: 2 } },
      ],
    ])
  })

  it('refuses a new entry in a closed task-round, and says why', async () => {
    const fake = engine()
    fake.competitions[0].phase!.rounds[0].state = 'Complete'
    renderApp({ respond: fake.respond, path: tamaR1 })

    expect(await screen.findByText(/An organiser must reopen it before this pilot can be entered/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('lets a scorer the capture policy admits record, without the Organiser role', async () => {
    const fake = engine({ capturePolicy: { mode: 'AnyRegisteredPerson', capturers: [] } }, tama)
    renderApp({ respond: fake.respond, path: '/competitions/c-1/score/0/1/1/k-aroha' })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '300')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
  })

  it("explains the engine's refusal in a scorer's words", async () => {
    const fake = engine({ capturePolicy: { mode: 'AnyRegisteredPerson', capturers: [] } }, tama)
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '300')
    // The organiser closes the door in the meantime.
    fake.competitions[0].capturePolicy = { mode: 'OrganisersOnly', capturers: [] }
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/not on the list of people who can enter scores/)).toBeInTheDocument()
  })

  it('explains a score read refused by design', async () => {
    const fake = engine({ scoreRefusal: 'score.reflightRequiresRuling' })
    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [],
    })
    renderApp({ respond: fake.respond, path: tamaR1 })
    expect(await screen.findByText(/waiting on a reflight ruling/)).toBeInTheDocument()
  })
})

describe('drafts and replays', () => {
  it('keeps unsaved input across a reload', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '421')

    cleanup()
    renderApp({ respond: fake.respond, path: tamaR1 })

    expect(await screen.findByText('Unsaved entry restored')).toBeInTheDocument()
    const again = within(screen.getByRole('group', { name: 'Flight 1' }))
    expect(again.getByRole('textbox', { name: 'Flight time (s)' })).toHaveValue('421')

    await userEvent.click(screen.getByRole('button', { name: 'Discard it' }))
    expect(within(screen.getByRole('group', { name: 'Flight 1' })).getByRole('textbox', { name: 'Flight time (s)' })).toHaveValue('')
  })

  it('resumes a save whose answer was lost, adopting the replayed capture as done', async () => {
    const fake = engine()
    fake.loseNextResponse.add('/capture-measurement')
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '512')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '4')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/can't be reached, so this isn't saved yet/)).toBeInTheDocument()

    // A reload in between loses nothing either.
    cleanup()
    renderApp({ respond: fake.respond, path: tamaR1 })
    await screen.findByText('Unsaved entry restored')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    // The entry and flight weren't asked for twice; the lost capture was, and was adopted.
    expect(captures(fake).map(([path, body]) => `${path} ${(body as { metric?: string }).metric ?? ''}`.trim())).toEqual([
      '/open-entry',
      '/open-flight',
      '/capture-measurement flightTime',
      '/capture-measurement flightTime',
      '/capture-measurement landingDistance',
    ])
    expect(fake.measurement('e-100', 1, 'landingDistance')).toEqual({ kind: 'Number', number: 4 })
    expect(screen.queryByText('Already recorded')).not.toBeInTheDocument()
  })

  it('finds the entry when the answer to opening it was lost', async () => {
    const fake = engine()
    fake.loseNextResponse.add('/open-entry')
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '512')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText(/can't be reached/)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(fake.calls.filter((c) => c.path === '/entries').at(-1)?.query).toMatchObject({
      CompetitionRef: 'c-1',
      RoundOrdinal: '1',
      CompetitorRef: 'k-tama',
    })
    expect(fake.measurement('e-100', 1, 'flightTime')).toEqual({ kind: 'Number', number: 512 })
  })
})

describe('correcting a value', () => {
  it("doesn't take someone else's value for a replay, and offers to correct it", async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '512')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '4')

    // Another scorer records Tama's flight time first.
    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 215 } } }],
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Already recorded')).toBeInTheDocument()
    expect(fake.measurement('e-1', 1, 'flightTime')).toEqual({ kind: 'Number', number: 215 })
    expect(fake.measurement('e-1', 1, 'landingDistance')).toEqual({ kind: 'Number', number: 4 })

    await userEvent.click(screen.getByRole('button', { name: 'Correct it to 512' }))
    expect(await screen.findByRole('textbox', { name: 'Correct value' })).toHaveValue('512')
    await userEvent.type(screen.getByRole('textbox', { name: 'Why' }), 'Mis-keyed on the other phone')
    await userEvent.click(screen.getByRole('button', { name: 'Correct it' }))

    expect(await screen.findByText('Flight 1, flight time is now 512.')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/amend-measurement')?.body).toEqual({
      entryRef: { value: 'e-1' },
      flightSequence: 1,
      metric: 'flightTime',
      newValue: { kind: 'Number', number: 512 },
      reason: 'Mis-keyed on the other phone',
      by: 'Pete',
      changeInstrument: false,
    })
    expect(fake.measurement('e-1', 1, 'flightTime')).toEqual({ kind: 'Number', number: 512 })
  })

  it('needs a reason, and explains a value that was never recorded', async () => {
    const fake = engine()
    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
    })
    renderApp({ respond: fake.respond, path: tamaR1 })

    await userEvent.click(await screen.findByRole('button', { name: 'Correct a recorded value…' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Flight number' }), '1')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Measurement' }), 'Landing distance (m)')
    await userEvent.type(screen.getByRole('textbox', { name: 'Correct value' }), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Correct it' }))
    expect(await screen.findByText('Say why the value is being corrected.')).toBeInTheDocument()
    expect(fake.calls.some((c) => c.path === '/amend-measurement')).toBe(false)

    await userEvent.type(screen.getByRole('textbox', { name: 'Why' }), 'Tape re-read')
    await userEvent.click(screen.getByRole('button', { name: 'Correct it' }))
    expect(await screen.findByText(/Nothing has been recorded for that yet/)).toBeInTheDocument()
  })
})

describe('recorded values', () => {
  it('shows what SoarScore holds, with the correction and its reason', async () => {
    const fake = engine()
    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [
        {
          sequence: 1,
          measurements: { flightTime: { kind: 'Number', number: 512 } },
          originals: { flightTime: { kind: 'Number', number: 215 } },
          capturedAts: { flightTime: '2026-10-03T01:00:00Z' },
          measurementAmendments: {
            flightTime: [
              {
                newValue: { kind: 'Number', number: 512 },
                instrument: null,
                reason: 'Mis-keyed',
                by: 'Pete',
                at: '2026-10-03T02:00:00Z',
              },
            ],
          },
        },
      ],
    })
    renderApp({ respond: fake.respond, path: tamaR1 })

    const recorded = within(await screen.findByRole('group', { name: 'Recorded flight 1' }))
    expect(recorded.getByText('512')).toBeInTheDocument()
    expect(recorded.getByText(/Was 215 — Mis-keyed by Pete/)).toBeInTheDocument()

    await userEvent.click(recorded.getByRole('button', { name: 'Correct' }))
    expect(await screen.findByRole('textbox', { name: 'Correct value' })).toHaveValue('512')
  })

  it('reports the stored value when another scorer got there first', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '512')

    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 215 } } }],
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const panel = within(await screen.findByRole('group', { name: 'Already recorded' }))
    expect(panel.getByText('215')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Correct it to 512' })).toBeInTheDocument()
  })

  it('adopts a replay when SoarScore already holds the same value', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '4')

    // Another phone captures the same missing value first.
    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [
        {
          sequence: 1,
          measurements: {
            flightTime: { kind: 'Number', number: 400 },
            landingDistance: { kind: 'Number', number: 4 },
          },
        },
      ],
    })
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '400')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(screen.queryByText('Already recorded')).not.toBeInTheDocument()
  })

  it('opens the live entry where more than one Original entry exists', async () => {
    const fake = engine()
    fake.competitions[0].entries!.push(
      {
        id: 'e-1',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-tama',
        role: 'Original',
        annulled: true,
        flights: [],
      },
      {
        id: 'e-2',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-tama',
        role: 'Original',
        flights: [],
      },
    )
    renderApp({ respond: fake.respond, path: tamaR1 })

    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.queryByText(/more than one entry/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Add a flight' }))
    const flight = within(screen.getByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (s)' }), '300')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(fake.measurement('e-2', 1, 'flightTime')).toEqual({ kind: 'Number', number: 300 })
    expect(fake.measurement('e-1', 1, 'flightTime')).toBeUndefined()
  })
})
