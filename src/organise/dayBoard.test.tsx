// The organiser's day board (organiser-day-board.md WI-1, WI-2, WI-4),
// driven through the screen over the fake engine: what it lists, each ruling's
// one command and body, the re-reads after it (law 7), and the refusals it
// explains.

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

const day = '/competitions/c-1/organise/day'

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

async function card(name: RegExp) {
  return within(await screen.findByRole('group', { name }))
}

describe('the chase list', () => {
  it('names who each task-round waits on, and what for, linking each pilot to their Score page', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push(
      // Tama: recorded but the landing is awaited; the overfly seconds the class assumes are not.
      {
        id: 'e-tama',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-tama',
        role: 'Original',
        flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
      },
      // Aroha: an entry with no flight.
      { id: 'e-aroha', round: 1, groupId: 'g-1-1', competitorId: 'k-aroha', role: 'Original', flights: [] },
      // Kiri: everything the score needs.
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
    renderApp({ respond: fake.respond, path: day })

    const r1 = await card(/^Round 1 · Task F5J - Thermal duration$/)
    expect(r1.getByText('Drawn')).toBeInTheDocument()
    const waiting = within(await r1.findByRole('list', { name: 'Waiting on' }))
    const rows = waiting.getAllByRole('listitem').map((row) => row.textContent)
    expect(rows).toEqual([
      'TamaGroup 1 · Flight 1 awaits Landing distance (m)',
      'ArohaGroup 1 · No flights',
      'MereGroup 2 · Not recorded',
    ])
    expect(waiting.getByRole('link', { name: 'Mere' })).toHaveAttribute('href', '/competitions/c-1/score/0/1/1/k-mere')
  })

  it('says in facts when a task-round is waiting on no one, and shows the engine’s state', async () => {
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
    renderApp({ respond: fake.respond, path: day })

    const r2 = await card(/^Round 2 · /)
    expect(r2.getByText('Complete')).toBeInTheDocument()
    expect(
      await r2.findByText('Every pilot drawn here has an entry, and no flight is waiting for a value.'),
    ).toBeInTheDocument()
    expect(r2.queryByText(/done|finished/i)).not.toBeInTheDocument()
  })

  it('waits for the draw to be accepted before reading who is recorded', async () => {
    const fake = engine({ phase: { ...accepted(), status: 'drawn' } })
    renderApp({ respond: fake.respond, path: day })

    expect(await screen.findAllByText('Draw waiting to be accepted.')).toHaveLength(2)
    expect(reads(fake, '/task-round-recording')).toBe(0)
  })

  it('is for organisers only', async () => {
    renderApp({ respond: engine({}, tama).respond, path: day })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /^Round 1/ })).not.toBeInTheDocument()
  })

  it('lists the competition’s Organise pages under it in the side menu, for organisers', async () => {
    renderApp({ respond: engine().respond, path: day })
    const main = within(await screen.findByRole('navigation', { name: 'Main' }))
    expect(await main.findByText('Club day')).toBeInTheDocument()
    expect(main.getByRole('link', { name: 'Draw' })).toHaveAttribute('href', '/competitions/c-1/organise/draw')
    expect(main.getByRole('link', { name: 'Day board' })).toHaveAttribute('aria-current', 'page')
    // Setup's path prefixes the others, but only the page itself is current.
    expect(main.getByRole('link', { name: 'Setup' })).not.toHaveAttribute('aria-current')
  })

  it('leaves the competition’s Organise pages out of the side menu for anyone else', async () => {
    renderApp({ respond: engine({}, tama).respond, path: '/competitions/c-1/results' })
    await screen.findByRole('heading', { name: 'Club day' })
    const main = within(screen.getByRole('navigation', { name: 'Main' }))
    expect(main.queryByRole('link', { name: 'Day board' })).not.toBeInTheDocument()
  })

  it('is one of the Organise pages, each a tab on every one of them', async () => {
    renderApp({ respond: engine().respond, path: day })
    const nav = within(await screen.findByRole('navigation', { name: 'Organise' }))
    expect(nav.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Setup', '/competitions/c-1/organise'],
      ['Draw', '/competitions/c-1/organise/draw'],
      ['Day board', '/competitions/c-1/organise/day'],
      ['History', '/competitions/c-1/organise/history'],
    ])
    expect(nav.getByRole('link', { name: 'Day board' })).toHaveAttribute('aria-current', 'page')
    expect(nav.getByRole('link', { name: 'Setup' })).not.toHaveAttribute('aria-current')
  })
})

describe('task-round rulings', () => {
  it('annuls a task-round with its reason in one command, then re-reads it', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: day })

    const r1 = await card(/^Round 1 · /)
    // A drawn task-round can be annulled, but there is nothing to reopen.
    expect(r1.queryByRole('button', { name: /Reopen/ })).not.toBeInTheDocument()
    await user.click(r1.getByRole('button', { name: 'Annul Round 1 · Task F5J - Thermal duration' }))
    await user.click(r1.getByRole('button', { name: 'Yes, annul' }))
    expect(r1.getByRole('alert')).toHaveTextContent('Say why. The reason is kept as the ruling.')
    expect(commands(fake)).toEqual([])

    const competitionReads = reads(fake, '/competition')
    const recordingReads = reads(fake, '/task-round-recording')
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Wind over the limit')
    await user.click(r1.getByRole('button', { name: 'Yes, annul' }))

    await waitFor(() => expect(r1.getByText('Annulled')).toBeInTheDocument())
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
    expect(r1.getByRole('button', { name: /^Reopen Round 1/ })).toBeInTheDocument()
    expect(r1.queryByRole('button', { name: /^Annul Round 1/ })).not.toBeInTheDocument()
  })

  it('reopens a complete task-round with its reason', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: day })

    const r2 = await card(/^Round 2 · /)
    await user.click(r2.getByRole('button', { name: /^Reopen Round 2/ }))
    await user.type(r2.getByRole('textbox', { name: /Reason/ }), 'A protest came in')
    await user.click(r2.getByRole('button', { name: 'Yes, reopen' }))

    await waitFor(() => expect(r2.getByText('Drawn')).toBeInTheDocument())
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
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: day })

    const r2 = await card(/^Round 2 · /)
    await user.click(r2.getByRole('button', { name: /^Reopen Round 2/ }))
    at(fake.firstCompetition.phase!.rounds, 1).state = 'Drawn'
    await user.type(r2.getByRole('textbox', { name: /Reason/ }), 'A protest came in')
    await user.click(r2.getByRole('button', { name: 'Yes, reopen' }))

    expect(await r2.findByRole('alert')).toHaveTextContent(
      'This task-round is not complete or annulled, so there is nothing to reopen. Look again.',
    )
  })

  it('says only organisers can when the engine refuses the role', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: refusing(fake, '/annul-task-round', 'auth.forbidden', 403), path: day })

    const r1 = await card(/^Round 1 · /)
    await user.click(r1.getByRole('button', { name: /^Annul Round 1/ }))
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Wind')
    await user.click(r1.getByRole('button', { name: 'Yes, annul' }))

    expect(await r1.findByRole('alert')).toHaveTextContent('Only organisers can do this.')
  })
})

describe('penalties against a pilot', () => {
  it('offers the class’s penalties that a competitor can take, and records one with its scope and task-round', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: day })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a penalty…' }))
    const penalty = section.getByRole('combobox', { name: 'Penalty' })
    // "Early launch" may only be scoped to a flight, which an entry takes.
    expect(
      within(penalty)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Unsafe flying', 'Flying outside the window'])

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

  it('explains that a zeroing penalty needs its task-round, then records it with one', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: day })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a penalty…' }))
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Tama')
    await user.selectOptions(section.getByRole('combobox', { name: 'Penalty' }), 'Flying outside the window')
    expect(section.getByText('Applies to: Task-round')).toBeInTheDocument()
    await user.click(section.getByRole('button', { name: 'Record penalty' }))
    expect(await section.findByRole('alert')).toHaveTextContent(
      'This penalty zeroes a score, so choose the task-round it applies to.',
    )

    await user.selectOptions(
      section.getByRole('combobox', { name: /Task-round/ }),
      'Round 2 · Task F5J - Thermal duration',
    )
    await user.click(section.getByRole('button', { name: 'Record penalty' }))
    await waitFor(() =>
      expect(section.getByRole('list', { name: 'Recorded penalties' })).toHaveTextContent(
        /Tama \(#\d\): Flying outside the window, Task-round \(by Pete\)/,
      ),
    )
    expect(at(commands(fake), 1)).toEqual([
      '/record-competition-penalty',
      expect.objectContaining({ taskRound: { phaseOrdinal: 0, roundOrdinal: 2, taskRoundOrdinal: 1 } }),
    ])
  })

  it.each([
    ['auth.forbidden', 403, 'Only organisers can do this.'],
    ['recordPenalty.scopeNotAllowed', 400, "The class doesn't allow this penalty to apply that way."],
  ])('explains the engine’s %s refusal', async (code, status, words) => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: refusing(fake, '/record-competition-penalty', code, status), path: day })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a penalty…' }))
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Kiri')
    await user.click(section.getByRole('button', { name: 'Record penalty' }))

    expect(await section.findByRole('alert')).toHaveTextContent(words)
  })

  it('says so when no penalty has been recorded', async () => {
    renderApp({ respond: engine().respond, path: day })
    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    expect(await section.findByText('No penalties recorded yet.')).toBeInTheDocument()
  })

  it('records a conduct ruling with its effect, amount and reason, and lists it', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: day })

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
    renderApp({ respond: fake.respond, path: day })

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

    await user.selectOptions(
      section.getByRole('combobox', { name: /Task-round/ }),
      'Round 2 · Task F5J - Thermal duration',
    )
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
    renderApp({ respond: fake.respond, path: day })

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
    renderApp({ respond: refusing(fake, '/record-discretionary-penalty', code, status), path: day })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a conduct ruling…' }))
    await user.selectOptions(section.getByRole('combobox', { name: 'Pilot' }), 'Kiri')
    await user.type(section.getByRole('textbox', { name: 'Points to deduct' }), '5')
    await user.type(section.getByRole('textbox', { name: /Reason/ }), 'Because')
    await user.click(section.getByRole('button', { name: 'Record ruling' }))

    expect(await section.findByRole('alert')).toHaveTextContent(words)
  })

  it('asks for the pilot before sending anything', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: day })

    const section = within(await screen.findByRole('region', { name: 'Penalties against a pilot' }))
    await user.click(section.getByRole('button', { name: 'Record a penalty…' }))
    await user.click(section.getByRole('button', { name: 'Record penalty' }))
    expect(section.getByRole('alert')).toHaveTextContent('Choose the pilot the penalty is against.')
    expect(commands(fake)).toEqual([])
  })

  it('offers only the conduct ruling when the class has no penalty a competitor can take', async () => {
    const fake = engine({
      classPhase: {
        tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS }],
        penalties: [at(PENALTIES, 2)],
      },
    })
    renderApp({ respond: fake.respond, path: day })
    await card(/^Round 1 · /)
    const section = within(screen.getByRole('region', { name: 'Penalties against a pilot' }))
    expect(section.queryByRole('button', { name: 'Record a penalty…' })).not.toBeInTheDocument()
    expect(section.getByRole('button', { name: 'Record a conduct ruling…' })).toBeInTheDocument()
  })
})
