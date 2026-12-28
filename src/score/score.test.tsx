import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeAuth, renderApp, type Respond } from '../test/app'
import {
  DURATION_METRICS,
  FakeEngine,
  TASK_CATALOGUE,
  type FakeCompetition,
  type FakePerson,
  type FakePhase,
} from '../test/fakeEngine'
import { DRAFT_LIFETIME_MS } from '../drafts/store'
import { draftKey } from './draft'
import { at } from '../test/must'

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
    {
      taskRef,
      groups: [
        ['k-tama', 'k-aroha'],
        ['k-kiri', 'k-mere'],
      ],
    },
    {
      taskRef,
      groups: [
        ['k-aroha', 'k-kiri'],
        ['k-mere', 'k-tama'],
      ],
    },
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

/**
 * A recorded entry's form opens collapsed (CaptureForm, owner 2026-11-13), so
 * a test working on its fields opens the panel first.
 */
async function openAdditional() {
  await userEvent.click(await screen.findByRole('button', { name: /^Additional (Metrics|flights or metrics)$/ }))
}

const captures = (fake: FakeEngine) =>
  fake.calls.filter((c) => c.method === 'POST' && c.path !== '/link-sign-in').map((c) => [c.path, c.body])

afterEach(() => {
  window.localStorage.clear()
  vi.useRealTimers()
})

describe('choosing the task-round', () => {
  it('lists every task-round with how many pilots are still unrecorded', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
    })
    at(fake.firstCompetition.phase!.rounds, 1).state = 'Complete'
    renderApp({ respond: fake.respond, path: home })

    const nav = within(await screen.findByRole('navigation', { name: 'Task-rounds' }))
    const r1 = await nav.findByRole('link', { name: /Round 1 - Thermal duration/ })
    await waitFor(() => expect(r1).toHaveTextContent('3 of 4 not recorded'))
    expect(r1).toHaveTextContent('1 missing values')
    const r2 = nav.getByRole('link', { name: /Round 2 - Thermal duration/ })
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
    at(fake.firstCompetition.competitors!, 3).withdrawnAt = '2026-10-03T01:00:00Z'
    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
    })
    renderApp({ respond: fake.respond, path: round1 })

    const group1 = within(await screen.findByRole('navigation', { name: 'Group 1' }))
    const tamaLink = group1.getByRole('link', { name: /Tama/ })
    expect(tamaLink).toHaveTextContent('Missing values')
    expect(tamaLink).toHaveTextContent('Flight 1: landing distance')
    await waitFor(() => expect(tamaLink).toHaveTextContent('flight time 6:40'))
    expect(group1.getByRole('link', { name: /Aroha/ })).toHaveTextContent('Not recorded')
    const group2 = within(screen.getByRole('navigation', { name: 'Group 2' }))
    expect(group2.queryByRole('link', { name: /Mere/ })).not.toBeInTheDocument()
    expect(group2.getByText('Withdrawn')).toBeInTheDocument()
  })

  it('shows the values entered for each pilot, flight by flight', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push(
      {
        id: 'e-1',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-tama',
        role: 'Original',
        flights: [
          {
            sequence: 1,
            measurements: {
              flightTime: { kind: 'Number', number: 512.25 },
              landingDistance: { kind: 'Number', number: 2 },
            },
          },
        ],
      },
      {
        id: 'e-2',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-aroha',
        role: 'Original',
        flights: [
          { sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } },
          {
            sequence: 2,
            measurements: {
              flightTime: { kind: 'Number', number: 300 },
              landingDistance: { kind: 'Number', number: 5 },
            },
          },
        ],
      },
    )
    renderApp({ respond: fake.respond, path: round1 })

    const group1 = within(await screen.findByRole('navigation', { name: 'Group 1' }))
    const tamaLink = group1.getByRole('link', { name: /Tama/ })
    await waitFor(() => expect(tamaLink).toHaveTextContent('Flight 1: flight time 8:32.25, landing distance 2'))
    expect(tamaLink).toHaveTextContent('Recorded')
    const arohaLink = group1.getByRole('link', { name: /Aroha/ })
    await waitFor(() => expect(arohaLink).toHaveTextContent('Flight 1: flight time 6:40'))
    expect(arohaLink).toHaveTextContent('Flight 2: flight time 5:00, landing distance 5')
    expect(arohaLink).toHaveTextContent('Missing values')
    // One read for every pilot's values, not one per entry.
    expect(fake.calls.filter((c) => c.path === '/entry')).toEqual([])
    expect(fake.calls.find((c) => c.path === '/task-round-entries')?.query).toMatchObject({
      CompetitionRef: 'c-1',
      RoundOrdinal: '1',
      TaskRoundOrdinal: '1',
    })
  })

  it('still lists the pilots when the values entered so far fail to load', async () => {
    const fake = engine({ entriesDefect: true })
    renderApp({ respond: fake.respond, path: round1 })

    const group1 = within(await screen.findByRole('navigation', { name: 'Group 1' }))
    expect(group1.getByRole('link', { name: /Aroha/ })).toHaveTextContent('Not recorded')
    expect(await screen.findByText(/found a problem.*Tell an organiser/)).toHaveAttribute('role', 'status')
  })

  it('lists unrecorded pilots before recorded ones within the group (competitor-shell.md WI-9)', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [
        {
          sequence: 1,
          measurements: { flightTime: { kind: 'Number', number: 400 }, landingDistance: { kind: 'Number', number: 5 } },
        },
      ],
    })
    renderApp({ respond: fake.respond, path: round1 })

    const group1 = within(await screen.findByRole('navigation', { name: 'Group 1' }))
    const names = group1.getAllByRole('link').map((link) => link.textContent ?? '')
    expect(names[0]).toMatch(/Aroha/)
    expect(names[1]).toMatch(/Tama/)
  })

  it('narrows the pilot list by a name or a number (competitor-shell.md WI-9)', async () => {
    renderApp({ respond: engine().respond, path: round1 })
    await screen.findByRole('navigation', { name: 'Group 1' })

    const search = screen.getByRole('textbox', { name: 'Find a pilot' })
    await userEvent.type(search, 'Aroha')
    let group1 = within(screen.getByRole('navigation', { name: 'Group 1' }))
    expect(group1.getByRole('link', { name: /Aroha/ })).toBeInTheDocument()
    expect(group1.queryByRole('link', { name: /Tama/ })).not.toBeInTheDocument()

    // Aroha is competitor number 2.
    await userEvent.clear(search)
    await userEvent.type(search, '2')
    group1 = within(screen.getByRole('navigation', { name: 'Group 1' }))
    expect(group1.getByRole('link', { name: /Aroha/ })).toBeInTheDocument()
    expect(group1.queryByRole('link', { name: /Tama/ })).not.toBeInTheDocument()

    await userEvent.clear(search)
    await userEvent.type(search, 'Nobody')
    expect(await screen.findByText(/No pilots match/)).toBeInTheDocument()
  })

  it('steps between the draw’s rounds without going back to the round list', async () => {
    renderApp({ respond: engine().respond, path: round1 })

    // Round 1 is the first task-round, so only "next" leads on.
    const nav = within(await screen.findByRole('navigation', { name: 'Rounds' }))
    expect(nav.getByRole('button', { name: /Previous round/ })).toBeDisabled()
    expect(nav.getByRole('link', { name: /Next round/ })).toHaveAttribute('href', '/competitions/c-1/score/0/2/1')
  })

  it('steps back to the previous round from the last one', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/score/0/2/1' })

    const nav = within(await screen.findByRole('navigation', { name: 'Rounds' }))
    expect(nav.getByRole('link', { name: /Previous round/ })).toHaveAttribute('href', round1)
    expect(nav.getByRole('button', { name: /Next round/ })).toBeDisabled()
  })
})

describe('recording a flight', () => {
  it('opens the entry, the flight and each typed metric, then shows the engine’s result', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32.7')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '3')
    expect(flight.getByRole('textbox', { name: 'Overfly seconds (s)' })).toHaveAttribute(
      'placeholder',
      'Blank counts as 0',
    )
    expect(
      within(flight.getByRole('radiogroup', { name: 'Touched by competitor' })).getByRole('radio', {
        name: 'Not recorded',
      }),
    ).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    // Announced, not just shown (engineering-rigour.md WI-8).
    const saved = await screen.findByRole('status', { name: 'Saved' })
    expect(within(saved).getByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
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
        {
          entryRef: { value: 'e-100' },
          flightSequence: 1,
          metric: 'flightTime',
          value: { kind: 'Number', number: 512.7 },
        },
      ],
      [
        '/capture-measurement',
        {
          entryRef: { value: 'e-100' },
          flightSequence: 1,
          metric: 'landingDistance',
          value: { kind: 'Number', number: 3 },
        },
      ],
    ])
    const result = await screen.findByRole('region', { name: 'Results' })
    // The recorded flight time as a stopwatch reads it, and its raw points
    // (entry-card-results-table.md WI-2, WI-3).
    const table = within(result).getByRole('table', { name: /values and points/ })
    const flightTime = within(table).getByRole('row', { name: /Flight time/ })
    const figures = within(flightTime).getAllByRole('cell')
    expect(within(at(figures, 0)).getByText('8:32.7')).toBeInTheDocument()
    expect(at(figures, 1)).toHaveTextContent('512.7')
    expect(at(figures, 2)).toHaveTextContent('—')
    expect(result).toHaveTextContent('Scored')
    expect(screen.getByRole('link', { name: 'Next pilot not recorded' })).toHaveAttribute(
      'href',
      '/competitions/c-1/score/0/1/1/k-aroha',
    )
  })

  it('shows a fixed award added after normalising on its own row (entry-card-normalised-points.md WI-1)', async () => {
    const fake = engine({
      classPhase: {
        tasks: [
          {
            code: 'F5J',
            name: 'Thermal duration',
            metrics: DURATION_METRICS,
            normalised: [{ points: 25 }],
          },
        ],
        rounds: { kind: 'FixedSequence', maxRounds: 20 },
      },
      entries: [
        {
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
                landingDistance: { kind: 'Number', number: 2 },
              },
            },
          ],
        },
      ],
    })
    renderApp({ respond: fake.respond, path: tamaR1 })

    const result = await screen.findByRole('region', { name: 'Results' })
    const table = within(result).getByRole('table', { name: /values and points/ })
    // A term that reads no metric has no value to sit beside: it gets its own
    // row, with its points in the Normalised column and Raw saying none.
    const term = within(table).getByRole('row', { name: /Term 1/ })
    const cells = within(term).getAllByRole('cell')
    expect(at(cells, 1)).toHaveTextContent('—')
    expect(at(cells, 2)).toHaveTextContent('25')
  })

  // engineering-rigour.md WI-1: the flag is three choices, and each sends
  // exactly what the old checkbox sent.
  it.each([
    ['Not recorded', undefined],
    ['Yes', { kind: 'Flag', flag: true }],
    ['No', { kind: 'Flag', flag: false }],
  ] as const)('sends a flag chosen as %s exactly as recorded', async (choice, sent) => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const flag = within(flight.getByRole('radiogroup', { name: 'Touched by competitor' }))
    expect(flight.getByText('Not recorded counts as no')).toBeInTheDocument()
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '5')
    await userEvent.click(flag.getByRole('radio', { name: choice }))
    expect(flag.getByRole('radio', { name: choice })).toBeChecked()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('SoarScore has it. Its result is below.')
    expect(fake.measurement('e-100', 1, 'touchedByCompetitor')).toEqual(sent)
    // The whole wire body, so the shape can't drift from what the checkbox sent.
    const capture = (metric: string, value: unknown) => ({
      entryRef: { value: 'e-100' },
      flightSequence: 1,
      metric,
      value,
    })
    expect(fake.calls.filter((c) => c.path === '/capture-measurement').map((c) => c.body)).toEqual([
      capture('flightTime', { kind: 'Number', number: 300 }),
      ...(sent ? [capture('touchedByCompetitor', sent)] : []),
    ])
    expect(fake.measurement('e-100', 1, 'overflySeconds')).toBeUndefined()
  })

  it('takes a flag back to not recorded, sending nothing for it', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const flag = within(flight.getByRole('radiogroup', { name: 'Touched by competitor' }))
    await userEvent.click(flag.getByRole('radio', { name: 'Yes' }))
    await userEvent.click(flag.getByRole('radio', { name: 'No' }))
    await userEvent.click(flag.getByRole('radio', { name: 'Not recorded' }))
    expect(flag.getByRole('radio', { name: 'Not recorded' })).toBeChecked()
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('SoarScore has it. Its result is below.')
    expect(fake.measurement('e-100', 1, 'touchedByCompetitor')).toBeUndefined()
  })

  it('multiplies minutes up to total seconds', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    // Minutes alone mean whole minutes.
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '9')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('SoarScore has it. Its result is below.')
    expect(fake.measurement('e-100', 1, 'flightTime')).toEqual({ kind: 'Number', number: 540 })
  })

  it('sends the time as typed, to the last decimal place', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '1')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '11.165')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    // Not 71.16499999999999, the float sum (engineering-rigour.md WI-6).
    expect(fake.calls.find((c) => c.path === '/capture-measurement')?.body).toMatchObject({
      metric: 'flightTime',
      value: { kind: 'Number', number: 71.165 },
    })
  })

  it('refuses seconds that only look like a number', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '1e1')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Flight time must be minutes and seconds (seconds under 60).')).toBeInTheDocument()
    expect(captures(fake)).toEqual([])
  })

  it('refuses seconds of 60 or more', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '75')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Flight time must be minutes and seconds (seconds under 60).')).toBeInTheDocument()
    expect(captures(fake)).toEqual([])
  })

  it('numbers flights as typed, never by their position', async () => {
    const fake = engine({ classPhase: TASK_CATALOGUE, phase: accepted('B') })
    renderApp({ respond: fake.respond, path: tamaR1 })

    // Next to last flight scores two flights, so two start ready.
    const first = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const second = within(screen.getByRole('group', { name: 'Flight 2' }))
    await userEvent.type(first.getByRole('textbox', { name: 'Flight time (sec)' }), '45')
    await userEvent.clear(second.getByRole('textbox', { name: 'Flight number' }))
    await userEvent.type(second.getByRole('textbox', { name: 'Flight number' }), '3')
    await userEvent.type(second.getByRole('textbox', { name: 'Flight time (sec)' }), '58')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('SoarScore has it. Its result is below.')
    expect(fake.calls.filter((c) => c.path === '/open-flight').map((c) => c.body)).toEqual([
      { entryRef: { value: 'e-100' }, sequence: 1 },
      { entryRef: { value: 'e-100' }, sequence: 3 },
    ])
  })

  it('names the pilot page with pilot, round, group and task', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    expect(await screen.findByRole('heading', { name: 'Tama' })).toBeInTheDocument()
    expect(screen.getByText('Round 1 - Thermal duration')).toBeInTheDocument()
    expect(screen.getByText('Group 1')).toBeInTheDocument()
  })

  it('hides the flight number and add button for a single-flight task', async () => {
    const singlePhase = {
      tasks: [
        {
          code: 'S',
          name: 'Single flight',
          metrics: DURATION_METRICS,
          flights: { $kind: 'single' as const },
          maxLaunches: 1,
        },
      ],
    }
    const fake = engine({ classPhase: singlePhase, phase: accepted('S') })
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    expect(flight.queryByRole('textbox', { name: 'Flight number' })).not.toBeInTheDocument()
    expect(flight.queryByText('Flight 1')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add a flight' })).not.toBeInTheDocument()

    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(fake.calls.filter((c) => c.path === '/open-flight').map((c) => c.body)).toEqual([
      { entryRef: { value: 'e-100' }, sequence: 1 },
    ])
  })

  it('treats a single-flight task as single even without a numeric launch limit', async () => {
    // The engine's identifier is the `single` flight selection; a limit
    // bound to a parameter carries no number the UI could read.
    const singlePhase = {
      tasks: [{ code: 'S', name: 'Single flight', metrics: DURATION_METRICS, flights: { $kind: 'single' as const } }],
    }
    const fake = engine({ classPhase: singlePhase, phase: accepted('S') })
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    expect(flight.queryByRole('textbox', { name: 'Flight number' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add a flight' })).not.toBeInTheDocument()
  })

  it('checks what was typed before sending anything', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), 'ten')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('Flight time must be minutes and seconds (seconds under 60).')).toBeInTheDocument()
    expect(captures(fake)).toEqual([])
  })

  it('offers only the missing values of a pilot already entered', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
    })
    renderApp({ respond: fake.respond, path: tamaR1 })

    await openAdditional()
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    expect(flight.queryByRole('textbox', { name: 'Flight time (min)' })).not.toBeInTheDocument()
    expect(flight.queryByRole('textbox', { name: 'Flight time (sec)' })).not.toBeInTheDocument()
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('SoarScore has it. Its result is below.')
    expect(captures(fake)).toEqual([
      [
        '/capture-measurement',
        {
          entryRef: { value: 'e-1' },
          flightSequence: 1,
          metric: 'landingDistance',
          value: { kind: 'Number', number: 2 },
        },
      ],
    ])
  })

  it('refuses a new entry in a closed task-round, and says why', async () => {
    const fake = engine()
    at(fake.firstCompetition.phase!.rounds, 0).state = 'Complete'
    renderApp({ respond: fake.respond, path: tamaR1 })

    expect(await screen.findByText(/An organiser must reopen it before this pilot can be entered/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('lets a scorer the capture policy admits record, without the Organiser role', async () => {
    const fake = engine({ capturePolicy: { mode: 'CompetitorsOnly', capturers: [] } }, tama)
    renderApp({ respond: fake.respond, path: '/competitions/c-1/score/0/1/1/k-aroha' })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
  })

  it("explains the engine's refusal in a scorer's words", async () => {
    const fake = engine({ capturePolicy: { mode: 'CompetitorsOnly', capturers: [] } }, tama)
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '5')
    // The organiser closes the door in the meantime.
    fake.firstCompetition.capturePolicy = { mode: 'OrganisersOnly', capturers: [] }
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/not admitted to enter scores/)).toBeInTheDocument()
  })

  it('scrolls a field that takes focus clear of the stuck Save (score-form-save-reach.md WI-3)', async () => {
    const scroll = vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView')
    renderApp({ respond: engine().respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const height = flight.getByRole('textbox', { name: 'Landing distance (m)' })
    act(() => height.focus())
    await waitFor(() => expect(scroll.mock.contexts).toContain(height.closest('.mantine-InputWrapper-root')))
    scroll.mockRestore()
  })

  it('scrolls the engine’s refusal into view (score-form-save-reach.md WI-3)', async () => {
    const scroll = vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView')
    const fake = engine({ capturePolicy: { mode: 'CompetitorsOnly', capturers: [] } }, tama)
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '5')
    fake.firstCompetition.capturePolicy = { mode: 'OrganisersOnly', capturers: [] }
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const refusal = await screen.findByRole('alert', { name: 'Not saved yet' })
    expect(scroll.mock.contexts).toContain(refusal)
    scroll.mockRestore()
  })

  it('scrolls a refusal tied to no field into view, each time (score-form-save-reach.md WI-3)', async () => {
    const scroll = vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView')
    renderApp({ respond: engine().respond, path: tamaR1 })
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
    const refusal = await screen.findByRole('alert', { name: 'Not sent' })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(scroll.mock.contexts.filter((element) => element === refusal)).toHaveLength(2)
    scroll.mockRestore()
  })

  it('scrolls a flag’s whole field, message and all, clear of Save (score-form-save-reach.md WI-3)', async () => {
    const scroll = vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView')
    renderApp({ respond: engine().respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const flag = flight.getByRole('radiogroup', { name: 'Touched by competitor' })
    act(() => within(flag).getByRole('radio', { name: 'Yes' }).focus())
    await waitFor(() => expect(scroll.mock.contexts).toContain(flag.closest('.flag-field')))
    scroll.mockRestore()
  })

  it('brings up a field’s message when Enter saves from that field (score-form-save-reach.md WI-3)', async () => {
    renderApp({ respond: engine().respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const height = flight.getByRole('textbox', { name: 'Landing distance (m)' })
    await userEvent.type(height, 'x')
    const scroll = vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView')
    await userEvent.keyboard('{Enter}')

    expect(height).toHaveAttribute('aria-invalid', 'true')
    expect(scroll.mock.contexts).toContain(height.closest('.mantine-InputWrapper-root'))
    scroll.mockRestore()
  })

  it('shows only the competition’s name on a phone above the form (score-form-save-reach.md WI-1)', async () => {
    renderApp({ respond: engine().respond, path: tamaR1 })
    await screen.findByRole('button', { name: 'Save' })
    const name = screen.getByRole('heading', { level: 1, name: 'Club day' })
    expect(name.nextElementSibling).toHaveClass('mantine-visible-from-sm')
  })

  it('explains a score read refused by design', async () => {
    const fake = engine({ scoreRefusal: 'score.reflightRequiresRuling' })
    fake.firstCompetition.entries!.push({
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

describe('competitors-only capture', () => {
  const policy = { mode: 'CompetitorsOnly' as const, capturers: [] }

  it('lets a competitor record for another pilot, moving on within the round', async () => {
    const fake = engine({ capturePolicy: policy }, tama)
    renderApp({ respond: fake.respond, path: '/competitions/c-1/score/0/1/1/k-aroha' })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Next pilot not recorded' })).toHaveAttribute(
      'href',
      '/competitions/c-1/score/0/1/1/k-kiri',
    )
  })

  it('keeps out someone outside the field', async () => {
    const wiremu: FakePerson = { id: 'p-wiremu', name: 'Wiremu', email: 'wiremu@example.org', roles: [] }
    renderApp({ respond: engine({ capturePolicy: policy }, wiremu).respond, path: round1 })

    expect(await screen.findByText("You can't enter scores for this competition")).toBeInTheDocument()
    expect(screen.getByText(/Only competitors entered in this competition/)).toBeInTheDocument()
  })
})

describe('own-entry-only capture', () => {
  const policy = { mode: 'OwnEntryOnly' as const, capturers: [] }
  const ownEngine = (me: FakePerson = tama) => engine({ capturePolicy: policy }, me)

  it('takes a pilot straight to their own page, skipping the pilot choice', async () => {
    renderApp({ respond: ownEngine().respond, path: round1 })

    // No pilot choice: a choice of one is no choice. The round page
    // redirects to the pilot's own entry form.
    expect(await screen.findByRole('heading', { name: 'Tama' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: /Group/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← All rounds' })).toHaveAttribute('href', home)
  })

  it("links each round straight to the pilot's own page", async () => {
    renderApp({ respond: ownEngine().respond, path: home })

    const nav = within(await screen.findByRole('navigation', { name: 'Task-rounds' }))
    const r1 = nav.getByRole('link', { name: /Round 1 - Thermal duration/ })
    expect(r1).toHaveAttribute('href', tamaR1)
    expect(nav.getByRole('link', { name: /Round 2 - Thermal duration/ })).toHaveAttribute(
      'href',
      '/competitions/c-1/score/0/2/1/k-tama',
    )
  })

  it('still shows organisers every pilot', async () => {
    renderApp({ respond: ownEngine(pete).respond, path: round1 })

    const group1 = within(await screen.findByRole('navigation', { name: 'Group 1' }))
    expect(group1.getByRole('link', { name: /Aroha/ })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Group 2' })).toBeInTheDocument()
  })

  it('refuses another pilot’s page with a link to the pilot’s own', async () => {
    renderApp({ respond: ownEngine().respond, path: '/competitions/c-1/score/0/1/1/k-aroha' })

    expect(await screen.findByText("Scores can't be entered here")).toBeInTheDocument()
    expect(screen.getByText(/pilots enter only their own scores/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Enter your own score' })).toHaveAttribute('href', tamaR1)
  })

  it('moves a pilot to their own next group after saving', async () => {
    const fake = ownEngine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32.7')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '3')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Next pilot not recorded' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Your next group' })).toHaveAttribute(
      'href',
      '/competitions/c-1/score/0/2/1/k-tama',
    )
  })

  it('explains the engine’s not-own-entry refusal when the policy tightens mid-save', async () => {
    const fake = engine({ capturePolicy: { mode: 'CompetitorsOnly', capturers: [] } }, tama)
    renderApp({ respond: fake.respond, path: '/competitions/c-1/score/0/1/1/k-aroha' })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '5')
    // The organiser tightens the policy in the meantime.
    fake.firstCompetition.capturePolicy = { mode: 'OwnEntryOnly', capturers: [] }
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/only their own scores/)).toBeInTheDocument()
  })

  it('refuses an entry opened for someone else at the API', async () => {
    const fake = ownEngine()
    const open = (competitorId: string) =>
      fake.respond(
        new Request('https://engine.test/open-entry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            competitionRef: { value: 'c-1' },
            phaseOrdinal: 0,
            roundOrdinal: 1,
            taskRoundOrdinal: 1,
            groupRef: { value: 'g-1-1' },
            competitorRef: { value: competitorId },
          }),
        }),
      )
    const denied = await open('k-aroha')
    expect(denied.status).toBe(403)
    expect(await denied.json()).toMatchObject({ title: 'auth.capturePolicy.notOwnEntry' })
    expect((await open('k-tama')).status).toBe(200)
  })
})

describe('drafts and replays', () => {
  it('keeps unsaved input across a reload', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '7')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '1')

    cleanup()
    renderApp({ respond: fake.respond, path: tamaR1 })

    expect(await screen.findByText('Unsaved entry restored')).toBeInTheDocument()
    const again = within(screen.getByRole('group', { name: 'Flight 1' }))
    expect(again.getByRole('textbox', { name: 'Flight time (min)' })).toHaveValue('7')
    expect(again.getByRole('textbox', { name: 'Flight time (sec)' })).toHaveValue('1')

    await userEvent.click(screen.getByRole('button', { name: 'Discard it' }))
    expect(
      within(screen.getByRole('group', { name: 'Flight 1' })).getByRole('textbox', { name: 'Flight time (min)' }),
    ).toHaveValue('')
    expect(
      within(screen.getByRole('group', { name: 'Flight 1' })).getByRole('textbox', { name: 'Flight time (sec)' }),
    ).toHaveValue('')
  })

  describe('on a shared phone', () => {
    const rangi: FakePerson = { id: 'p-rangi', name: 'Rangi', email: 'rangi@example.org', roles: ['Organiser'] }

    function renderShared(respond: Respond = engine().respond) {
      const auth = fakeAuth()
      renderApp({ auth, respond, path: tamaR1 })
      return { auth }
    }

    async function typeFlightTime(minutes: string) {
      const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
      await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), minutes)
    }

    const key = draftKey({ competitionId: 'c-1', phaseOrdinal: 0, roundOrdinal: 1, taskRoundOrdinal: 1 }, 'k-tama')

    async function signOut() {
      await userEvent.click(screen.getByRole('button', { name: 'Pete' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
      expect(await screen.findByText('Signing out discards 1 unsaved entry on this device.')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Yes, sign out' }))
    }

    async function expectNothingRestored() {
      const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
      expect(flight.getByRole('textbox', { name: 'Flight time (min)' })).toHaveValue('')
      expect(screen.queryByText('Unsaved entry restored')).not.toBeInTheDocument()
    }

    it('clears the drafts at sign-out, after saying how many', async () => {
      const { auth } = renderShared()
      await typeFlightTime('7')
      expect(window.localStorage.getItem(key)).not.toBeNull()

      await userEvent.click(screen.getByRole('button', { name: 'Pete' }))
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
      expect(await screen.findByText('Signing out discards 1 unsaved entry on this device.')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'No' }))
      expect(auth.signOut).not.toHaveBeenCalled()
      expect(window.localStorage.getItem(key)).not.toBeNull()

      // The menu is still open, so the sign-out is one tap away again.
      await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Yes, sign out' }))
      expect(auth.signOut).toHaveBeenCalledOnce()
      expect(window.localStorage.getItem(key)).toBeNull()

      cleanup()
      renderApp({ respond: engine().respond, path: tamaR1 })

      await expectNothingRestored()
    })

    it("doesn't show one person's draft to the next to sign in", async () => {
      renderApp({ respond: engine().respond, path: tamaR1 })
      await typeFlightTime('7')

      // Closed without signing out; someone else signs in on the same phone.
      cleanup()
      renderApp({ respond: engine({}, rangi).respond, path: tamaR1 })
      await expectNothingRestored()

      // Nor is it there when the first person comes back.
      cleanup()
      renderApp({ respond: engine().respond, path: tamaR1 })
      await expectNothingRestored()
    })

    it('discards a draft a week old', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(Date.UTC(2026, 9, 22, 9))
      renderApp({ respond: engine().respond, path: tamaR1 })
      await typeFlightTime('7')

      cleanup()
      vi.setSystemTime(Date.UTC(2026, 9, 22, 9) + DRAFT_LIFETIME_MS)
      renderApp({ respond: engine().respond, path: tamaR1 })

      await expectNothingRestored()
    })

    it('gives a draft saved before drafts had owners to the first person to sign in', async () => {
      renderApp({ respond: engine().respond, path: tamaR1 })
      await typeFlightTime('7')
      // Rewrite it as this app stored drafts before: the bare draft, no owner or time.
      const stored: unknown = JSON.parse(window.localStorage.getItem(key)!)
      if (typeof stored !== 'object' || stored === null || !('draft' in stored))
        throw new Error('Expected a stored draft.')
      window.localStorage.setItem(key, JSON.stringify(stored.draft))

      cleanup()
      renderApp({ respond: engine().respond, path: tamaR1 })
      expect(await screen.findByText('Unsaved entry restored')).toBeInTheDocument()
      expect(JSON.parse(window.localStorage.getItem(key)!)).toMatchObject({ owner: 'p-pete' })

      // From then on it is theirs alone.
      cleanup()
      renderApp({ respond: engine({}, rangi).respond, path: tamaR1 })
      await expectNothingRestored()
    })

    it("doesn't let a save still in flight write its draft back after sign-out", async () => {
      const fake = engine()
      let release!: () => void
      const held = new Promise<void>((resolve) => (release = resolve))
      let sent = 0
      // The first capture waits; the second never arrives, so no success clears the draft.
      const respond: Respond = async (request) => {
        if (new URL(request.url).pathname !== '/capture-measurement') return fake.respond(request)
        sent += 1
        if (sent > 1) throw new TypeError('Failed to fetch')
        await held
        return fake.respond(request)
      }
      renderShared(respond)
      const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
      await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
      await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32')
      await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '4')
      await userEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(sent).toBe(1))
      expect(window.localStorage.getItem(key)).not.toBeNull()

      await signOut()
      expect(window.localStorage.getItem(key)).toBeNull()
      release()

      expect(await screen.findByText(/can't be reached/)).toBeInTheDocument()
      expect(sent).toBe(2)
      expect(window.localStorage.getItem(key)).toBeNull()
    })
  })

  it('resumes a save whose answer was lost, adopting the replayed capture as done', async () => {
    const fake = engine()
    fake.loseNextResponse.add('/capture-measurement')
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '4')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/can't be reached, so this isn't saved yet/)).toBeInTheDocument()

    // A reload in between loses nothing either.
    cleanup()
    renderApp({ respond: fake.respond, path: tamaR1 })
    await screen.findByText('Unsaved entry restored')
    await openAdditional()
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    // The entry and flight weren't asked for twice; the lost capture was, and was adopted.
    expect(
      captures(fake).map(([path, body]) => `${path} ${(body as { metric?: string }).metric ?? ''}`.trim()),
    ).toEqual([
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
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText(/can't be reached/)
    await openAdditional()
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(fake.calls.filter((c) => c.path === '/entries').at(-1)?.query).toMatchObject({
      CompetitionRef: 'c-1',
      RoundOrdinal: '1',
      CompetitorRef: 'k-tama',
    })
    expect(fake.measurement('e-100', 1, 'flightTime')).toEqual({ kind: 'Number', number: 512 })
  })
})

describe('problems at the field', () => {
  it('marks the field, describes it with the problem, and focuses it', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const minutes = flight.getByRole('textbox', { name: 'Flight time (min)' })
    const seconds = flight.getByRole('textbox', { name: 'Flight time (sec)' })
    const landing = flight.getByRole('textbox', { name: 'Landing distance (m)' })
    await userEvent.type(seconds, '75')
    await userEvent.type(landing, '3')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const message = 'Flight time must be minutes and seconds (seconds under 60).'
    await waitFor(() => expect(seconds).toHaveAttribute('aria-invalid', 'true'))
    // jest-dom 8 takes a string (exact) or a RegExp, not an asymmetric matcher.
    expect(seconds).toHaveAccessibleDescription(/Flight time must be minutes and seconds \(seconds under 60\)\./)
    expect(minutes).toHaveAttribute('aria-invalid', 'true')
    expect(landing).not.toHaveAttribute('aria-invalid', 'true')
    // Focus goes to the half that says why, not the minutes marked beside it.
    expect(seconds).toHaveFocus()
    expect(screen.getByRole('alert', { name: 'Not sent' })).toHaveTextContent(
      'One field needs fixing first. It is marked above.',
    )
    expect(screen.getAllByText(message)).toHaveLength(1)
    expect(captures(fake)).toEqual([])

    // Fixing the field clears its mark.
    await userEvent.clear(seconds)
    await userEvent.type(seconds, '15')
    expect(seconds).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('alert', { name: 'Not sent' })).not.toBeInTheDocument()
  })

  it('puts a repeated flight number against the flight that repeats it', async () => {
    const fake = engine({ classPhase: TASK_CATALOGUE, phase: accepted('B') })
    renderApp({ respond: fake.respond, path: tamaR1 })

    const first = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const second = within(screen.getByRole('group', { name: 'Flight 2' }))
    await userEvent.type(first.getByRole('textbox', { name: 'Flight time (sec)' }), '45')
    const number = second.getByRole('textbox', { name: 'Flight number' })
    await userEvent.clear(number)
    await userEvent.type(number, '1')
    await userEvent.type(second.getByRole('textbox', { name: 'Flight time (sec)' }), '50')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(number).toHaveAttribute('aria-invalid', 'true'))
    expect(number).toHaveAccessibleDescription('Flight 1 is listed twice.')
    expect(number).toHaveFocus()
    expect(first.getByRole('textbox', { name: 'Flight number' })).not.toHaveAttribute('aria-invalid', 'true')
    expect(captures(fake)).toEqual([])
  })

  it('drops a removed flight’s problems from the summary', async () => {
    const fake = engine({ classPhase: TASK_CATALOGUE, phase: accepted('B') })
    renderApp({ respond: fake.respond, path: tamaR1 })

    await screen.findByRole('group', { name: 'Flight 1' })
    const second = within(screen.getByRole('group', { name: 'Flight 2' }))
    await userEvent.type(second.getByRole('textbox', { name: 'Flight time (sec)' }), '75')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert', { name: 'Not sent' })).toHaveTextContent('One field needs fixing first.')

    await userEvent.click(second.getByRole('button', { name: 'Remove' }))
    expect(screen.queryByRole('alert', { name: 'Not sent' })).not.toBeInTheDocument()
  })

  it('keeps a problem tied to no field in the summary', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    await screen.findByRole('group', { name: 'Flight 1' })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert', { name: 'Not sent' })).toHaveTextContent('Type at least one value.')
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
  })

  it('marks each missing part of a correction, and focuses the first', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { touchedByCompetitor: { kind: 'Flag', flag: true } } }],
    })
    renderApp({ respond: fake.respond, path: tamaR1 })

    await userEvent.click(await screen.findByRole('button', { name: 'Correct a recorded value…' }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Measurement' }), 'Touched by competitor')
    await userEvent.click(screen.getByRole('button', { name: 'Correct it' }))

    const number = screen.getByRole('textbox', { name: 'Flight number' })
    await waitFor(() => expect(number).toHaveFocus())
    expect(number).toHaveAccessibleDescription('Which flight? Give its number: 1, 2, 3…')
    const flag = screen.getByRole('radiogroup', { name: 'Correct value' })
    expect(flag).toHaveAttribute('aria-invalid', 'true')
    expect(flag).toHaveAccessibleDescription('Give the correct value. Choose yes or no')
    expect(screen.getByRole('textbox', { name: 'Why' })).toHaveAccessibleDescription(
      'Say why the value is being corrected. Kept with the correction',
    )

    // With the number given, focus goes to the flag's choices.
    await userEvent.type(number, '1')
    await userEvent.click(screen.getByRole('button', { name: 'Correct it' }))
    await waitFor(() => expect(within(flag).getByRole('radio', { name: 'Yes' })).toHaveFocus())
    expect(fake.calls.some((c) => c.path === '/amend-measurement')).toBe(false)
  })
})

describe('saving from the keyboard', () => {
  it('saves on Enter, and moves on from the minutes instead of saving', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const minutes = flight.getByRole('textbox', { name: 'Flight time (min)' })
    const seconds = flight.getByRole('textbox', { name: 'Flight time (sec)' })
    expect(minutes).toHaveAttribute('inputmode', 'numeric')
    expect(minutes).toHaveAttribute('enterkeyhint', 'next')
    expect(seconds).toHaveAttribute('inputmode', 'decimal')
    expect(seconds).toHaveAttribute('enterkeyhint', 'go')
    expect(flight.getByRole('textbox', { name: 'Landing distance (m)' })).toHaveAttribute('inputmode', 'decimal')

    await userEvent.type(minutes, '8{Enter}')
    expect(seconds).toHaveFocus()
    expect(captures(fake)).toEqual([])
    await userEvent.type(seconds, '32{Enter}')

    expect(await screen.findByRole('status', { name: 'Saved' })).toBeInTheDocument()
    expect(fake.measurement('e-100', 1, 'flightTime')).toEqual({ kind: 'Number', number: 512 })
  })

  it('runs the composite once however often Enter is pressed while it saves', async () => {
    const fake = engine()
    // Hold the first command until released, so the save is in flight.
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    const respond: Respond = async (request) => {
      if (new URL(request.url).pathname === '/open-entry') await held
      return fake.respond(request)
    }
    renderApp({ respond, path: tamaR1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    const seconds = flight.getByRole('textbox', { name: 'Flight time (sec)' })
    await userEvent.type(seconds, '45')
    // Two Enters in one tick, before React re-renders: the browser's own
    // guard (no implicit submit past a disabled Save) isn't up yet.
    const form = seconds instanceof HTMLInputElement ? seconds.form : null
    if (!form) throw new Error('the capture form is not a form')
    act(() => {
      form.requestSubmit()
      form.requestSubmit()
    })
    await userEvent.type(seconds, '{Enter}{Enter}')
    release()

    expect(await screen.findByRole('status', { name: 'Saved' })).toBeInTheDocument()
    expect(captures(fake).map(([path]) => path)).toEqual(['/open-entry', '/open-flight', '/capture-measurement'])
  })

  it('moves on from the value to Why, and corrects once however often it is sent', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { landingDistance: { kind: 'Number', number: 4 } } }],
    })
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    const respond: Respond = async (request) => {
      if (new URL(request.url).pathname === '/amend-measurement') await held
      return fake.respond(request)
    }
    renderApp({ respond, path: tamaR1 })

    await userEvent.click(await screen.findByRole('button', { name: 'Correct a recorded value…' }))
    const sequence = screen.getByRole('textbox', { name: 'Flight number' })
    await userEvent.type(sequence, '1{Enter}')
    expect(screen.getByRole('combobox', { name: 'Measurement' })).toHaveFocus()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Measurement' }), 'Landing distance (m)')
    const value = screen.getByRole('textbox', { name: 'Correct value' })
    expect(value).toHaveAttribute('enterkeyhint', 'next')
    await userEvent.type(value, '2{Enter}')
    const why = screen.getByRole('textbox', { name: 'Why' })
    expect(why).toHaveFocus()
    expect(fake.calls.some((c) => c.path === '/amend-measurement')).toBe(false)
    await userEvent.type(why, 'Tape re-read')
    const form = value instanceof HTMLInputElement ? value.form : null
    if (!form) throw new Error('the correction is not a form')
    act(() => {
      form.requestSubmit()
      form.requestSubmit()
    })
    await userEvent.click(screen.getByRole('button', { name: 'Correct it' }))
    release()

    expect(await screen.findByRole('status', { name: 'Corrected' })).toBeInTheDocument()
    expect(fake.calls.filter((c) => c.path === '/amend-measurement')).toHaveLength(1)
  })
})

describe('correcting a value', () => {
  it("doesn't take someone else's value for a replay, and offers to correct it", async () => {
    vi.spyOn(window.HTMLElement.prototype, 'scrollIntoView')
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '4')

    // Another scorer records Tama's flight time first.
    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 215 } } }],
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await openAdditional()
    const already = await screen.findByRole('status', { name: 'Already recorded' })
    // It can land behind the stuck Save (score-form-save-reach.md WI-3).
    expect(vi.mocked(window.HTMLElement.prototype.scrollIntoView).mock.contexts).toContain(already)
    expect(fake.measurement('e-1', 1, 'flightTime')).toEqual({ kind: 'Number', number: 215 })
    expect(fake.measurement('e-1', 1, 'landingDistance')).toEqual({ kind: 'Number', number: 4 })

    await userEvent.click(screen.getByRole('button', { name: 'Correct it to 8:32' }))
    expect(await screen.findByRole('textbox', { name: 'Correct value (min)' })).toHaveValue('8')
    expect(screen.getByRole('textbox', { name: 'Correct value (sec)' })).toHaveValue('32')
    await userEvent.type(screen.getByRole('textbox', { name: 'Why' }), 'Mis-keyed on the other phone')
    await userEvent.click(screen.getByRole('button', { name: 'Correct it' }))

    const corrected = await screen.findByRole('status', { name: 'Corrected' })
    expect(within(corrected).getByText('Flight 1, flight time is now 512.')).toBeInTheDocument()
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
    fake.firstCompetition.entries!.push({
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

describe('correcting a flag', () => {
  it('offers only yes and no, and sends the flag chosen', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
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
            touchedByCompetitor: { kind: 'Flag', flag: true },
          },
        },
      ],
    })
    renderApp({ respond: fake.respond, path: tamaR1 })

    await userEvent.click(await screen.findByRole('button', { name: 'Correct a recorded value…' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Flight number' }), '1')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Measurement' }), 'Touched by competitor')
    const flag = within(screen.getByRole('radiogroup', { name: 'Correct value' }))
    expect(flag.getAllByRole('radio')).toHaveLength(2)
    expect(flag.queryByRole('radio', { name: 'Not recorded' })).not.toBeInTheDocument()
    expect(screen.getByText('Choose yes or no')).toBeInTheDocument()
    await userEvent.click(flag.getByRole('radio', { name: 'No' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Why' }), 'Did not touch')
    await userEvent.click(screen.getByRole('button', { name: 'Correct it' }))

    await screen.findByRole('status', { name: 'Corrected' })
    expect(fake.calls.find((c) => c.path === '/amend-measurement')?.body).toMatchObject({
      flightSequence: 1,
      metric: 'touchedByCompetitor',
      newValue: { kind: 'Flag', flag: false },
    })
  })
})

describe('recorded values', () => {
  it('shows what SoarScore holds, with the correction and its reason', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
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
    expect(recorded.getByText('8:32')).toBeInTheDocument()
    expect(recorded.getByText(/Flight time: was 3:35 — Mis-keyed by Pete/)).toBeInTheDocument()

    // The card is read-only: correction opens from its own button below it
    // (entry-card-results-table.md).
    expect(recorded.queryByRole('button')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Correct a recorded value…' }))
    expect(await screen.findByRole('heading', { name: 'Correct a recorded value' })).toBeInTheDocument()
  })

  it('reports the stored value when another scorer got there first', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32')

    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 215 } } }],
    })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await openAdditional()
    const panel = within(await screen.findByRole('status', { name: 'Already recorded' }))
    expect(panel.getByText('215')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Correct it to 8:32' })).toBeInTheDocument()
  })

  it('adopts a replay when SoarScore already holds the same value', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: tamaR1 })
    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '4')

    // Another phone captures the same missing value first.
    fake.firstCompetition.entries!.push({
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
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '6')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '40')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(screen.queryByText('Already recorded')).not.toBeInTheDocument()
  })

  it('opens the live entry where more than one Original entry exists', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push(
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

    await openAdditional()
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.queryByText(/more than one entry/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Add a flight' }))
    const flight = within(screen.getByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    expect(fake.measurement('e-2', 1, 'flightTime')).toEqual({ kind: 'Number', number: 300 })
    expect(fake.measurement('e-1', 1, 'flightTime')).toBeUndefined()
  })
})

describe('an annulled entry (director-shell-run-the-day.md WI-8)', () => {
  it('shows a read-only note with its reason, who and when, and a link to the task-round', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      annulled: true,
      annulment: { reason: 'Flew over the pits', by: 'Pete' },
      flights: [],
    })
    renderApp({ respond: fake.respond, path: tamaR1 })

    const note = await screen.findByRole('group', { name: 'Entry annulled' })
    expect(note).toHaveTextContent('Flew over the pits')
    expect(note).toHaveTextContent(
      `By Pete, ${new Date('2026-10-03T03:00:00Z').toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })}`,
    )
    expect(within(note).getByRole('link', { name: 'Open the task-round' })).toHaveAttribute(
      'href',
      '/competitions/c-1/organise/day/0/1/1',
    )
  })

  it('shows no note when only a reflight is annulled, not the live Original', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push(
      { id: 'e-1', round: 1, groupId: 'g-1-1', competitorId: 'k-tama', role: 'Original', flights: [] },
      {
        id: 'e-2',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-tama',
        role: 'Entitled',
        annulled: true,
        annulment: { reason: 'Reflown under protest', by: 'Pete' },
        flights: [],
      },
    )
    renderApp({ respond: fake.respond, path: tamaR1 })

    await openAdditional()
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Entry annulled' })).not.toBeInTheDocument()
  })
})
