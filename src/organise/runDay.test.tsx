// Run the day (director-shell-run-the-day.md WI-6, WI-7, WI-8): the master
// list, the selected task-round's detail, the lifecycle and the rulings, driven
// through the screens over the fake engine. Each ruling is one command with one
// body, and each re-reads what it changed (law 7); each refusal the screen
// explains is covered. The old day-board test is retired here.

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp, type Respond } from '../test/app'
import { DURATION_METRICS, FakeEngine, type FakeCompetition, type FakePerson, type FakePhase } from '../test/fakeEngine'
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

const accepted = (): FakePhase => ({
  status: 'accepted',
  rounds: [
    {
      taskRef: 'F5J',
      groups: [
        ['k-tama', 'k-aroha'],
        ['k-kiri', 'k-mere'],
      ],
    },
    {
      taskRef: 'F5J',
      groups: [
        ['k-aroha', 'k-kiri'],
        ['k-mere', 'k-tama'],
      ],
      state: 'Complete',
    },
  ],
})

const PENALTIES = [
  {
    infractionType: 'Unsafe flying',
    effects: [{ effect: 'DeductPoints' as const, points: 100 }],
    permittedScopes: null,
  },
  {
    infractionType: 'Flying outside the window',
    effects: [{ effect: 'ZeroRound' as const }],
    permittedScopes: ['TaskRound' as const],
  },
  {
    infractionType: 'Early launch',
    effects: [{ effect: 'ZeroFlight' as const }],
    permittedScopes: ['Flight' as const],
  },
]

function engine(competition: Partial<FakeCompetition> = {}, me: FakePerson = pete) {
  return new FakeEngine(me, {
    people: [pete, tama, aroha, kiri, mere].filter((p) => p.id !== me.id),
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: field(),
        phase: accepted(),
        classPhase: {
          tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS }],
          rounds: { kind: 'FixedSequence', maxRounds: 20 },
          penalties: PENALTIES,
        },
        ...competition,
      },
    ],
  })
}

const master = '/competitions/c-1/organise/day'
const detail = (round: number, taskRound = 1) => `/competitions/c-1/organise/day/0/${round}/${taskRound}`

/** The fake engine, except that `path` is refused with `code`, as the real engine would. */
function refusing(fake: FakeEngine, path: string, code: string, status = 400): Respond {
  return (request) =>
    new URL(request.url).pathname === path
      ? new Response(JSON.stringify({ title: code, status }), {
          status,
          headers: { 'Content-Type': 'application/problem+json' },
        })
      : fake.respond(request)
}

const commands = (fake: FakeEngine) =>
  fake.calls.filter((c) => c.method === 'POST' && c.path !== '/link-sign-in').map((c) => [c.path, c.body])

const reads = (fake: FakeEngine, path: string) => fake.calls.filter((c) => c.method === 'GET' && c.path === path).length

async function waitingOn() {
  return within(await screen.findByRole('list', { name: 'Waiting on' }))
}

describe('the master list', () => {
  it('lists every drawn task-round with its outstanding count and links each to its detail', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: master })

    const nav = within(await screen.findByRole('navigation', { name: 'Task-rounds' }))
    const r1 = nav.getByRole('link', { name: /^Round 1 - Thermal duration/ })
    await waitFor(() => expect(r1).toHaveTextContent('4 of 4 still to record'))
    // Exactly as many as are named: all four, and no count of a rest.
    expect(within(r1).getByText('Tama, Aroha, Kiri, Mere')).toBeInTheDocument()
    expect(r1).toHaveAttribute('href', detail(1))
    expect(nav.getByRole('link', { name: /^Round 2 - / })).toHaveAttribute('href', detail(2))
  })

  it('names the pilots with no entry yet in each row, in draw order', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
      id: 'e-aroha',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-aroha',
      role: 'Original',
      flights: [],
    })
    renderApp({ respond: fake.respond, path: master })

    const nav = within(await screen.findByRole('navigation', { name: 'Task-rounds' }))
    const r1 = nav.getByRole('link', { name: /^Round 1 - / })
    await waitFor(() => expect(r1).toHaveTextContent('3 of 4 still to record'))
    expect(within(r1).getByText('Tama, Kiri, Mere')).toBeInTheDocument()
  })

  it('cuts a long list of names short with a count of the rest', async () => {
    const extra = ['Hemi', 'Ngaio'].map((name) => ({
      id: `p-${name.toLowerCase()}`,
      name,
      email: `${name.toLowerCase()}@example.org`,
      roles: [],
    }))
    const fake = new FakeEngine(pete, {
      people: [tama, aroha, kiri, mere, ...extra],
      competitions: [
        {
          id: 'c-1',
          name: 'Club day',
          competitors: [
            ...field(),
            ...extra.map((person, i) => ({
              id: `k-${person.name.toLowerCase()}`,
              personId: person.id,
              number: i + 5,
              withdrawnAt: null,
            })),
          ],
          phase: {
            status: 'accepted',
            rounds: [
              {
                taskRef: 'F5J',
                groups: [
                  ['k-tama', 'k-aroha', 'k-kiri'],
                  ['k-mere', 'k-hemi', 'k-ngaio'],
                ],
              },
            ],
          },
          classPhase: {
            tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS }],
            rounds: { kind: 'FixedSequence', maxRounds: 20 },
          },
        },
      ],
    })
    renderApp({ respond: fake.respond, path: master })

    const nav = within(await screen.findByRole('navigation', { name: 'Task-rounds' }))
    expect(await nav.findByText('Tama, Aroha, Kiri, Mere and 2 more')).toBeInTheDocument()
  })

  it('says a task-round whose draw is not accepted, and reads no recording for it', async () => {
    const fake = engine({ phase: { ...accepted(), status: 'drawn' } })
    renderApp({ respond: fake.respond, path: master })

    const nav = within(await screen.findByRole('navigation', { name: 'Task-rounds' }))
    await waitFor(() => expect(nav.getAllByText('Draw waiting to be accepted')).toHaveLength(2))
    expect(reads(fake, '/task-round-recording')).toBe(0)
  })

  it('is for organisers only', async () => {
    renderApp({ respond: engine({}, tama).respond, path: master })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Task-rounds' })).not.toBeInTheDocument()
  })
})

describe('the task-round detail', () => {
  it('names who it waits on, and what for, linking each pilot to their Score page', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push(
      {
        id: 'e-tama',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-tama',
        role: 'Original',
        flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
      },
      { id: 'e-aroha', round: 1, groupId: 'g-1-1', competitorId: 'k-aroha', role: 'Original', flights: [] },
      {
        id: 'e-kiri',
        round: 1,
        groupId: 'g-1-2',
        competitorId: 'k-kiri',
        role: 'Original',
        flights: [
          {
            sequence: 1,
            measurements: {
              flightTime: { kind: 'Number', number: 500 },
              landingDistance: { kind: 'Number', number: 2 },
            },
          },
        ],
      },
    )
    renderApp({ respond: fake.respond, path: detail(1) })

    expect(await screen.findByRole('heading', { name: 'Round 1 - Thermal duration' })).toBeInTheDocument()
    expect(screen.getByText('Drawn')).toBeInTheDocument()
    const waiting = await waitingOn()
    const rows = waiting.getAllByRole('listitem').map((row) => row.textContent)
    expect(rows).toEqual([
      'TamaGroup 1 · Flight 1 awaits Landing distance (m)',
      'ArohaGroup 1 · No flights',
      'MereGroup 2 · Not recorded',
    ])
    expect(waiting.getByRole('link', { name: 'Mere' })).toHaveAttribute('href', '/competitions/c-1/score/0/1/1/k-mere')
  })

  it('says in facts when it waits on no one, and shows the engine’s state', async () => {
    const fake = engine()
    for (const [id, competitorId, groupId] of [
      ['e-1', 'k-aroha', 'g-2-1'],
      ['e-2', 'k-kiri', 'g-2-1'],
      ['e-3', 'k-mere', 'g-2-2'],
      ['e-4', 'k-tama', 'g-2-2'],
    ] as const) {
      fake.firstCompetition.entries!.push({
        id,
        round: 2,
        groupId,
        competitorId,
        role: 'Original',
        flights: [
          {
            sequence: 1,
            measurements: {
              flightTime: { kind: 'Number', number: 300 },
              landingDistance: { kind: 'Number', number: 1 },
            },
          },
        ],
      })
    }
    renderApp({ respond: fake.respond, path: detail(2) })

    expect(await screen.findByText('Complete')).toBeInTheDocument()
    expect(
      await screen.findByText('Every pilot drawn here has an entry, and no flight is waiting for a value.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/done|finished/i)).not.toBeInTheDocument()
  })

  it('renders the results group by group, the engine’s values only', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push({
      id: 'e-kiri',
      round: 2,
      groupId: 'g-2-1',
      competitorId: 'k-kiri',
      role: 'Original',
      flights: [
        {
          sequence: 1,
          measurements: {
            flightTime: { kind: 'Number', number: 500 },
            landingDistance: { kind: 'Number', number: 2 },
          },
        },
      ],
    })
    renderApp({ respond: fake.respond, path: detail(2) })

    const group1 = await screen.findByRole('table', { name: 'Group 1' })
    expect(within(group1).getByRole('row', { name: /Kiri/ })).toHaveTextContent('1000')
  })

  it('polls its recording and result reads at 30 s, so a lone phone stays live', async () => {
    const fake = engine()
    const { queryClient } = renderApp({ respond: fake.respond, path: detail(1) })
    await screen.findByRole('heading', { name: 'Round 1 - Thermal duration' })

    const interval = (key: unknown[]) =>
      (queryClient.getQueryCache().find({ queryKey: key })?.options as { refetchInterval?: number })?.refetchInterval
    await waitFor(() => expect(interval(['task-round-recording', 'c-1', 0, 1, 1])).toBe(30_000))
    expect(interval(['task-round-result', 'c-1', 0, 1, 1])).toBe(30_000)
  })

  it('says the draw is not accepted, and reads no recording', async () => {
    const fake = engine({ phase: { ...accepted(), status: 'drawn' } })
    renderApp({ respond: fake.respond, path: detail(1) })

    expect(
      await screen.findByText('Draw waiting to be accepted, so nothing can be entered or scored yet.'),
    ).toBeInTheDocument()
    expect(reads(fake, '/task-round-recording')).toBe(0)
  })

  it('is not found for a task-round the draw doesn’t have', async () => {
    renderApp({ respond: engine().respond, path: detail(9, 1) })
    expect(await screen.findByRole('heading', { name: 'Task-round not found' })).toBeInTheDocument()
  })

  it('links to the competition’s History', async () => {
    renderApp({ respond: engine().respond, path: detail(1) })
    expect(await screen.findByRole('link', { name: 'History' })).toHaveAttribute(
      'href',
      '/competitions/c-1/organise/history',
    )
  })

  it('on a phone shows the detail alone, with a way back to the master', async () => {
    renderApp({ respond: engine().respond, path: detail(1) })

    await screen.findByRole('heading', { name: 'Round 1 - Thermal duration' })
    // jsdom reports a narrow viewport, so the master list is not beside it.
    expect(screen.queryByRole('navigation', { name: 'Task-rounds' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Run the day' })).toHaveAttribute('href', master)
  })
})

describe('the task-round lifecycle', () => {
  it('completes an open task-round after confirming, one command', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(1) })

    await userEvent.click(await screen.findByRole('button', { name: 'Complete…' }))
    expect(await screen.findByRole('group', { name: 'Complete Round 1 - Thermal duration?' })).toBeInTheDocument()
    expect(fake.commands).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Yes, complete' }))

    expect(commands(fake)).toEqual([
      [
        '/complete-task-round',
        { competitionRef: { value: 'c-1' }, phaseOrdinal: 0, roundOrdinal: 1, taskRoundOrdinal: 1 },
      ],
    ])
    await waitFor(() => expect(screen.getByText('Complete')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Complete…' })).not.toBeInTheDocument()
  })

  it('annuls a drawn task-round with its reason, then re-reads it', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(1) })

    expect(screen.queryByRole('button', { name: /Reopen/ })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Annul Round 1 - Thermal duration' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, annul' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Say why. The reason is kept as the ruling.')
    expect(fake.commands).toEqual([])

    const competitionReads = reads(fake, '/competition')
    const recordingReads = reads(fake, '/task-round-recording')
    await userEvent.type(screen.getByRole('textbox', { name: /Reason/ }), 'Wind over the limit')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, annul' }))

    await waitFor(() => expect(screen.getByText('Annulled')).toBeInTheDocument())
    expect(commands(fake)).toEqual([
      [
        '/annul-task-round',
        {
          competitionRef: { value: 'c-1' },
          phaseOrdinal: 0,
          roundOrdinal: 1,
          taskRoundOrdinal: 1,
          reason: 'Wind over the limit',
        },
      ],
    ])
    expect(reads(fake, '/competition')).toBeGreaterThan(competitionReads)
    expect(reads(fake, '/task-round-recording')).toBeGreaterThan(recordingReads)
    // Annulled, it can be reopened and not annulled again.
    expect(screen.getByRole('button', { name: /^Reopen Round 1/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Annul Round 1/ })).not.toBeInTheDocument()
  })

  it('reopens a complete task-round with its reason', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(2) })

    await userEvent.click(await screen.findByRole('button', { name: /^Reopen Round 2/ }))
    await userEvent.type(screen.getByRole('textbox', { name: /Reason/ }), 'A protest came in')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, reopen' }))

    await waitFor(() => expect(screen.getByText('Drawn')).toBeInTheDocument())
    expect(commands(fake)).toEqual([
      [
        '/reopen-task-round',
        {
          competitionRef: { value: 'c-1' },
          phaseOrdinal: 0,
          roundOrdinal: 2,
          taskRoundOrdinal: 1,
          reason: 'A protest came in',
        },
      ],
    ])
    expect(at(fake.firstCompetition.phase!.rounds, 1).state).toBe('Drawn')
  })

  it('explains the engine’s refusal when someone else reopened it first', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(2) })

    await userEvent.click(await screen.findByRole('button', { name: /^Reopen Round 2/ }))
    at(fake.firstCompetition.phase!.rounds, 1).state = 'Drawn'
    await userEvent.type(screen.getByRole('textbox', { name: /Reason/ }), 'A protest came in')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, reopen' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This task-round is not complete or annulled, so there is nothing to reopen. Look again.',
    )
  })

  it('says only organisers can when the engine refuses the role', async () => {
    const fake = engine()
    renderApp({ respond: refusing(fake, '/annul-task-round', 'auth.forbidden', 403), path: detail(1) })

    await userEvent.click(await screen.findByRole('button', { name: /^Annul Round 1/ }))
    await userEvent.type(screen.getByRole('textbox', { name: /Reason/ }), 'Wind')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, annul' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Only organisers can do this.')
  })
})

describe('penalties against a pilot', () => {
  it('are on the master page, not the selected detail', async () => {
    renderApp({ respond: engine().respond, path: master })
    expect(await screen.findByRole('region', { name: 'Penalties against a pilot' })).toBeInTheDocument()
  })

  it('records a class penalty with its scope and task-round, one command', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: master })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a penalty…' }))
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Kiri')
    await user.selectOptions(section.getByRole('combobox', { name: 'Applies to' }), 'Competition')
    await user.click(section.getByRole('button', { name: 'Record penalty' }))

    await waitFor(() =>
      expect(section.getByRole('list', { name: 'Recorded penalties' })).toHaveTextContent(
        /Kiri \(#\d\): Unsafe flying, Competition \(by Pete\)/,
      ),
    )
    expect(commands(fake)).toEqual([
      [
        '/record-competition-penalty',
        {
          competitionRef: { value: 'c-1' },
          competitorRef: { value: 'k-kiri' },
          infractionType: 'Unsafe flying',
          scope: 'Competition',
          taskRound: null,
          by: 'Pete',
        },
      ],
    ])
  })

  it('asks for the pilot before sending anything', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: master })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a penalty…' }))
    await user.click(section.getByRole('button', { name: 'Record penalty' }))
    expect(section.getByRole('alert')).toHaveTextContent('Choose the pilot the penalty is against.')
    expect(commands(fake)).toEqual([])
  })

  it('offers the class’s penalties a competitor can take, excluding a Flight-only one', async () => {
    const user = userEvent.setup()
    renderApp({ respond: engine().respond, path: master })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a penalty…' }))
    const penalty = section.getByRole('combobox', { name: 'Penalty' })
    expect(
      within(penalty)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Unsafe flying', 'Flying outside the window'])
  })

  it('explains that a zeroing penalty needs its task-round, then records it with one', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: master })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a penalty…' }))
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Tama')
    await user.selectOptions(section.getByRole('combobox', { name: 'Penalty' }), 'Flying outside the window')
    expect(section.getByText('Applies to: Task-round')).toBeInTheDocument()
    await user.click(section.getByRole('button', { name: 'Record penalty' }))
    expect(await section.findByRole('alert')).toHaveTextContent(
      'This penalty zeroes a score, so choose the task-round it applies to.',
    )

    const taskRound = section.getByRole('combobox', { name: /Task-round/ })
    await user.selectOptions(taskRound, within(taskRound).getByRole('option', { name: /Round 2/ }))
    await user.click(section.getByRole('button', { name: 'Record penalty' }))
    await waitFor(() =>
      expect(section.getByRole('list', { name: 'Recorded penalties' })).toHaveTextContent(
        /Tama \(#\d\): Flying outside the window, Task-round \(by Pete\)/,
      ),
    )
    expect(commands(fake)).toContainEqual([
      '/record-competition-penalty',
      expect.objectContaining({ taskRound: { phaseOrdinal: 0, roundOrdinal: 2, taskRoundOrdinal: 1 } }),
    ])
  })

  it.each([
    ['auth.forbidden', 403, 'Only organisers can do this.'],
    ['recordPenalty.scopeNotAllowed', 400, "The class doesn't allow this penalty to apply that way."],
  ])('explains the engine’s %s refusal on a class penalty', async (code, status, words) => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: refusing(fake, '/record-competition-penalty', code, status), path: master })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a penalty…' }))
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Kiri')
    await user.click(section.getByRole('button', { name: 'Record penalty' }))

    expect(await section.findByRole('alert')).toHaveTextContent(words)
  })

  it('says so when no penalty has been recorded', async () => {
    renderApp({ respond: engine().respond, path: master })
    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    expect(await section.findByText('No penalties recorded yet.')).toBeInTheDocument()
  })

  it('records a conduct ruling with its effect, amount and reason, and lists it', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: master })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a conduct ruling…' }))
    // The engine always refuses to zero one flight for a ruling, so it isn't offered.
    expect(
      within(section.getByRole('combobox', { name: 'What it costs' }))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Deduct points', 'Zero the task', 'Zero the round', 'Disqualify'])
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Kiri')
    await user.type(section.getByRole('textbox', { name: 'Points to deduct' }), '25')
    await user.type(section.getByRole('textbox', { name: /Reason/ }), 'Flew over the pits')
    await user.click(section.getByRole('button', { name: 'Record ruling' }))

    await waitFor(() =>
      expect(section.getByRole('list', { name: 'Recorded penalties' })).toHaveTextContent(
        /Kiri \(#\d\): Conduct ruling \(−25\), Competition \(by Pete\)Reason: Flew over the pits/,
      ),
    )
    expect(commands(fake)).toEqual([
      [
        '/record-discretionary-penalty',
        {
          competitionRef: { value: 'c-1' },
          competitorRef: { value: 'k-kiri' },
          taskRound: null,
          effect: { effect: 'DeductPoints', points: 25 },
          reason: 'Flew over the pits',
          by: 'Pete',
        },
      ],
    ])
  })

  it('sends no amount for an effect that takes none, and asks for a task-round to zero one', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: master })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a conduct ruling…' }))
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Tama')
    await user.selectOptions(section.getByRole('combobox', { name: 'What it costs' }), 'Zero the round')
    expect(section.queryByRole('textbox', { name: 'Points to deduct' })).not.toBeInTheDocument()
    await user.type(section.getByRole('textbox', { name: /Reason/ }), 'Dangerous flying')
    await user.click(section.getByRole('button', { name: 'Record ruling' }))
    expect(await section.findByRole('alert')).toHaveTextContent(
      'This penalty zeroes a score, so choose the task-round it applies to.',
    )

    await user.selectOptions(section.getByRole('combobox', { name: /Task-round/ }), 'Round 2 - Thermal duration')
    await user.click(section.getByRole('button', { name: 'Record ruling' }))
    await waitFor(() => expect(commands(fake)).toHaveLength(2))
    expect(at(commands(fake), 1)).toEqual([
      '/record-discretionary-penalty',
      expect.objectContaining({
        effect: { effect: 'ZeroRound' },
        taskRound: { phaseOrdinal: 0, roundOrdinal: 2, taskRoundOrdinal: 1 },
      }),
    ])
  })

  it('asks for the pilot, the amount and the reason before sending anything', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: master })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a conduct ruling…' }))
    await user.click(section.getByRole('button', { name: 'Record ruling' }))
    expect(section.getByRole('alert')).toHaveTextContent('Choose the pilot the ruling is against.')
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Kiri')
    await user.click(section.getByRole('button', { name: 'Record ruling' }))
    expect(section.getByRole('alert')).toHaveTextContent('Say how many points to deduct.')
    await user.type(section.getByRole('textbox', { name: 'Points to deduct' }), '10')
    await user.click(section.getByRole('button', { name: 'Record ruling' }))
    expect(section.getByRole('alert')).toHaveTextContent('Say why. The reason is kept with the ruling.')
    expect(commands(fake)).toEqual([])
  })

  it.each([
    ['auth.forbidden', 403, 'Only organisers can do this.'],
    ['recordDiscretionaryPenalty.amountNotPositive', 400, 'Points to deduct must be more than zero.'],
    ['recordDiscretionaryPenalty.reasonRequired', 400, 'Say why. The reason is kept as the ruling.'],
    ['recordDiscretionaryPenalty.amountRequired', 400, 'Say how many points to deduct.'],
    ['recordDiscretionaryPenalty.amountForbidden', 400, 'Only a points deduction takes an amount.'],
    ['recordDiscretionaryPenalty.effectNotDefined', 400, 'SoarScore does not know that effect.'],
    ['recordDiscretionaryPenalty.zeroFlightRefused', 400, "can't zero a single flight"],
    ['recordDiscretionaryPenalty.zeroEffectRequiresTaskRound', 400, 'choose the task-round it applies to'],
  ])('explains the engine’s %s refusal of a conduct ruling', async (code, status, words) => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: refusing(fake, '/record-discretionary-penalty', code, status), path: master })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a conduct ruling…' }))
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Kiri')
    await user.type(section.getByRole('textbox', { name: 'Points to deduct' }), '5')
    await user.type(section.getByRole('textbox', { name: /Reason/ }), 'Because')
    await user.click(section.getByRole('button', { name: 'Record ruling' }))

    expect(await section.findByRole('alert')).toHaveTextContent(words)
  })

  it('offers only the conduct ruling when the class has no penalty a competitor can take', async () => {
    const fake = engine({
      classPhase: {
        tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS }],
        penalties: [at(PENALTIES, 2)],
      },
    })
    renderApp({ respond: fake.respond, path: master })
    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    expect(section.queryByRole('button', { name: 'Record a penalty…' })).not.toBeInTheDocument()
    expect(section.getByRole('button', { name: 'Record a conduct ruling…' })).toBeInTheDocument()
  })
})

describe('dummies to fly', () => {
  const slots = [{ label: 'Dummy 1' }, { label: 'Dummy 2', flyer: { value: 'k-tama' } }]

  it('lists the unflown dummies, an Open one open and a Drawn one with its flyer', async () => {
    const fake = engine({ dummySetting: 'Drawn', dummySlots: slots })
    renderApp({ respond: fake.respond, path: detail(1) })

    const list = within(await screen.findByRole('list', { name: 'Dummies to fly' }))
    const items = list.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Group 2 · Dummy 1')
    expect(items[0]).toHaveTextContent('Open')
    expect(within(items[0]!).getByRole('link', { name: 'Group 2 · Dummy 1' })).toHaveAttribute(
      'href',
      '/competitions/c-1/score/0/1/1/dummy/g-1-2/Dummy%201',
    )
    expect(items[1]).toHaveTextContent('Group 2 · Dummy 2')
    expect(items[1]).toHaveTextContent('Tama to fly')
  })

  it('drops a dummy once its flight is scored, and the section with the last one', async () => {
    const fake = engine({ dummySetting: 'Drawn', dummySlots: slots, scoreDummies: ['Dummy 1', 'Dummy 2'] })
    renderApp({ respond: fake.respond, path: detail(1) })

    await screen.findByRole('list', { name: 'Waiting on' })
    await waitFor(() => expect(reads(fake, '/task-round-result')).toBeGreaterThan(0))
    expect(screen.queryByRole('heading', { name: 'Dummies to fly' })).not.toBeInTheDocument()
  })

  it('shows no section when the draw has no dummies', async () => {
    renderApp({ respond: engine().respond, path: detail(1) })
    await screen.findByRole('list', { name: 'Waiting on' })
    expect(screen.queryByRole('heading', { name: 'Dummies to fly' })).not.toBeInTheDocument()
  })
})
