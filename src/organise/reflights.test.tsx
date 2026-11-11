// The Contest Director's reflights in the task-round detail
// (reflights.md WI-1 to WI-5; moved off the day board by
// director-shell-run-the-day.md WI-8), driven through the screen over the fake
// engine: each act's one command and its body, the form's own checks, the
// make-up rule, and the engine's refusal.

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp, type Respond } from '../test/app'
import { FakeEngine, type FakeCompetition, type FakePerson, type FakePhase } from '../test/fakeEngine'
import { spotProblem } from './reflights'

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

/** Round 1 with a reflight group the engine has marked, as a reload reads it back. */
const withMarkedReflight = (): FakePhase => ({
  status: 'accepted',
  rounds: [
    {
      taskRef: 'F5J',
      groups: [
        ['k-tama', 'k-aroha'],
        ['k-kiri', 'k-mere'],
        ['k-tama', 'k-mere'],
      ],
      reflightGroups: [3],
    },
    ...accepted().rounds.slice(1),
  ],
})

/** Two rounds of the same task: round 1 drawn, round 2 complete. */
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

function engine(competition: Partial<FakeCompetition> = {}) {
  return new FakeEngine(pete, {
    people: [tama, aroha, kiri, mere],
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: field(),
        phase: accepted(),
        classPhase: {
          tasks: [
            {
              code: 'F5J',
              name: 'Thermal duration',
              metrics: [{ name: 'flightTime', kind: 'Number', unit: 's' }],
            },
          ],
          rounds: { kind: 'FixedSequence', maxRounds: 20 },
        },
        ...competition,
      },
    ],
  })
}

const detail = (round: number) => `/competitions/c-1/organise/day/0/${round}/1`
const round1 = 'Round 1 · Task F5J - Thermal duration'
const round2 = 'Round 2 · Task F5J - Thermal duration'

const commands = (fake: FakeEngine) =>
  fake.calls.filter((c) => c.method === 'POST' && c.path !== '/link-sign-in').map((c) => [c.path, c.body])

/** The reflights section of the selected task-round's detail. */
async function card(name: string) {
  return within(await screen.findByRole('region', { name: `Reflights for ${name}` }))
}

describe('the reflight facts', () => {
  it('says a spot is needed for each pilot, from 1 to the group’s size, each once', () => {
    expect(spotProblem([1, undefined])).toBe('Give every pilot a spot.')
    expect(spotProblem([1, 3])).toBe('Spots run from 1 to 2.')
    expect(spotProblem([2, 2])).toBe('Each spot can be used once.')
    expect(spotProblem([2, 1])).toBeUndefined()
  })
})

describe('reflights on the day board', () => {
  it('adds a reflight group with its members and reason in one command, then re-reads the task-round', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(1) })

    const r1 = await card(round1)
    await user.click(r1.getByRole('button', { name: `Add reflight group to ${round1}` }))
    await user.click(r1.getByRole('checkbox', { name: 'Tama' }))
    await user.click(r1.getByRole('checkbox', { name: 'Mere' }))
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Collided on launch')
    await user.click(r1.getByRole('button', { name: 'Add group' }))

    await waitFor(() => expect(r1.getByRole('group', { name: `Reflight group 1 for ${round1}` })).toBeInTheDocument())
    expect(commands(fake)).toEqual([
      [
        '/append-reflight-group',
        {
          competitionRef: { value: 'c-1' },
          phaseOrdinal: 0,
          roundOrdinal: 1,
          taskRoundOrdinal: 1,
          members: [{ value: 'k-tama' }, { value: 'k-mere' }],
          reason: 'Collided on launch',
        },
      ],
    ])
  }, 20_000)

  it('finds a reflight group the engine marked after a reload, and lists only the marked ones', async () => {
    const fake = engine({ phase: withMarkedReflight() })
    renderApp({ respond: fake.respond, path: detail(1) })

    const r1 = await card(round1)
    const group = await r1.findByRole('group', { name: `Reflight group 1 for ${round1}` })
    expect(within(group).getByText('Reflight group 1: Tama, Mere')).toBeInTheDocument()
    expect(r1.queryByRole('group', { name: `Reflight group 2 for ${round1}` })).not.toBeInTheDocument()
    expect(commands(fake)).toEqual([])
  }, 20_000)

  it('asks for the pilots and a reason before sending anything', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(1) })

    const r1 = await card(round1)
    await user.click(r1.getByRole('button', { name: `Add reflight group to ${round1}` }))
    await user.click(r1.getByRole('button', { name: 'Add group' }))
    expect(r1.getByRole('alert')).toHaveTextContent('Choose the pilots who re-fly.')

    await user.click(r1.getByRole('checkbox', { name: 'Tama' }))
    await user.click(r1.getByRole('button', { name: 'Add group' }))
    expect(r1.getByRole('alert')).toHaveTextContent('Say why. The reason is kept with the group.')
    expect(commands(fake)).toEqual([])
  }, 20_000)

  it('assigns the group’s spots in one command, then opens a member’s entry with its role and reason', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(1) })

    const r1 = await card(round1)
    await user.click(r1.getByRole('button', { name: `Add reflight group to ${round1}` }))
    await user.click(r1.getByRole('checkbox', { name: 'Tama' }))
    await user.click(r1.getByRole('checkbox', { name: 'Mere' }))
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Collided on launch')
    await user.click(r1.getByRole('button', { name: 'Add group' }))

    const group = await r1.findByRole('group', { name: `Reflight group 1 for ${round1}` })
    await user.click(within(group).getByRole('button', { name: `Assign spots in reflight group for ${round1}` }))
    await user.type(within(group).getByRole('textbox', { name: 'Spot for Tama' }), '2')
    await user.type(within(group).getByRole('textbox', { name: 'Spot for Mere' }), '1')
    await user.click(within(group).getByRole('button', { name: 'Assign spots' }))
    await waitFor(() => expect(commands(fake)).toHaveLength(2))

    // Round 1 drew two groups, so the appended one is the third.
    expect(commands(fake)[1]).toEqual([
      '/assign-group-spots',
      {
        competitionRef: { value: 'c-1' },
        phaseOrdinal: 0,
        roundOrdinal: 1,
        taskRoundOrdinal: 1,
        groupRef: { value: 'g-1-3' },
        spots: [
          { competitorRef: { value: 'k-tama' }, spot: 2 },
          { competitorRef: { value: 'k-mere' }, spot: 1 },
        ],
      },
    ])

    await user.click(within(group).getByRole('button', { name: `Open reflight entry for Tama in ${round1}` }))
    await user.type(within(group).getByRole('textbox', { name: /Reason/ }), 'Collided on launch')
    await user.click(within(group).getByRole('button', { name: 'Open entry' }))

    await waitFor(() => expect(commands(fake)).toHaveLength(3))
    expect(commands(fake)[2]).toEqual([
      '/open-entry',
      {
        competitionRef: { value: 'c-1' },
        phaseOrdinal: 0,
        roundOrdinal: 1,
        taskRoundOrdinal: 1,
        groupRef: { value: 'g-1-3' },
        competitorRef: { value: 'k-tama' },
        role: 'Entitled',
        countsForRoundOrdinal: null,
        reason: 'Collided on launch',
      },
    ])
  }, 20_000)

  it('says round 1 has no earlier round to count for', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(1) })

    const r1 = await card(round1)
    await user.click(r1.getByRole('button', { name: `Add reflight group to ${round1}` }))
    await user.click(r1.getByRole('checkbox', { name: 'Tama' }))
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Late launch')
    await user.click(r1.getByRole('button', { name: 'Add group' }))
    const group1 = await r1.findByRole('group', { name: `Reflight group 1 for ${round1}` })
    await user.click(within(group1).getByRole('button', { name: `Open reflight entry for Tama in ${round1}` }))
    await user.click(within(group1).getByRole('checkbox', { name: /Flown with a later round/ }))
    expect(
      within(group1).getByText('No earlier round flies this task, so there is no round to count for.'),
    ).toBeInTheDocument()
  }, 20_000)

  it('counts a make-up flight for an earlier round of the same task', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(2) })

    // Round 2 is flown with Round 1's task, so Round 1 is the one it may count for.
    const r2 = await card(round2)
    await user.click(r2.getByRole('button', { name: `Add reflight group to ${round2}` }))
    await user.click(r2.getByRole('checkbox', { name: 'Aroha' }))
    await user.type(r2.getByRole('textbox', { name: /Reason/ }), 'Launch failure')
    await user.click(r2.getByRole('button', { name: 'Add group' }))
    const group2 = await r2.findByRole('group', { name: `Reflight group 1 for ${round2}` })
    await user.click(within(group2).getByRole('button', { name: `Open reflight entry for Aroha in ${round2}` }))
    await user.click(within(group2).getByRole('checkbox', { name: /Flown with a later round/ }))
    const counts = within(group2).getByRole('combobox', { name: 'Counts for round' })
    expect(
      within(counts)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Choose a round', 'Round 1'])

    await user.selectOptions(counts, 'Round 1')
    await user.type(within(group2).getByRole('textbox', { name: /Reason/ }), 'Flown with Round 3')
    await user.click(within(group2).getByRole('button', { name: 'Open entry' }))

    await waitFor(() => expect(commands(fake)).toHaveLength(2))
    expect(commands(fake)[1]?.[1]).toMatchObject({
      roundOrdinal: 2,
      groupRef: { value: 'g-2-3' },
      competitorRef: { value: 'k-aroha' },
      role: 'Entitled',
      countsForRoundOrdinal: 1,
      reason: 'Flown with Round 3',
    })
  }, 20_000)

  it('records a reflight ruling for the pilot named, with its reason and who ruled', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: fake.respond, path: detail(1) })

    const r1 = await card(round1)
    await user.click(r1.getByRole('button', { name: `Record reflight ruling for ${round1}` }))
    await user.click(r1.getByRole('button', { name: 'Record ruling' }))
    expect(r1.getByRole('alert')).toHaveTextContent('Choose the pilot the ruling is for.')

    await user.selectOptions(r1.getByRole('combobox', { name: 'Pilot' }), 'k-tama')
    await user.selectOptions(r1.getByRole('combobox', { name: 'Which score counts' }), 'BetterOf')
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Both flights were valid')
    await user.click(r1.getByRole('button', { name: 'Record ruling' }))

    await waitFor(() => expect(commands(fake)).toHaveLength(1))
    expect(commands(fake)).toEqual([
      [
        '/record-reflight-ruling',
        {
          competitionRef: { value: 'c-1' },
          phaseOrdinal: 0,
          roundOrdinal: 1,
          taskRoundOrdinal: 1,
          competitorRef: { value: 'k-tama' },
          selection: 'BetterOf',
          reason: 'Both flights were valid',
          by: 'Pete',
        },
      ],
    ])
  }, 20_000)

  it('shows the engine’s refusal against the form that caused it', async () => {
    const user = userEvent.setup()
    const fake = engine()
    const refuse = (request: Request) =>
      new URL(request.url).pathname === '/append-reflight-group'
        ? new Response(JSON.stringify({ title: 'appendReflightGroup.notPermitted', status: 400 }), {
            status: 400,
            headers: { 'Content-Type': 'application/problem+json' },
          })
        : fake.respond(request)
    renderApp({ respond: refuse, path: detail(1) })

    const r1 = await card(round1)
    await user.click(r1.getByRole('button', { name: `Add reflight group to ${round1}` }))
    await user.click(r1.getByRole('checkbox', { name: 'Tama' }))
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Collided on launch')
    await user.click(r1.getByRole('button', { name: 'Add group' }))

    await waitFor(() => expect(r1.getByRole('alert')).toBeInTheDocument())
    expect(r1.queryByRole('group', { name: `Reflight group 1 for ${round1}` })).not.toBeInTheDocument()
  }, 20_000)
})

/** The fake engine, except that `path` is refused with `code`, as the real engine would. */
function refusingPath(fake: FakeEngine, path: string, code: string): Respond {
  return (request) =>
    new URL(request.url).pathname === path
      ? new Response(JSON.stringify({ title: code, status: 400 }), {
          status: 400,
          headers: { 'Content-Type': 'application/problem+json' },
        })
      : fake.respond(request)
}

describe('the engine refuses a reflight act', () => {
  it('says a pilot already has a reflight entry for the round', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: refusingPath(fake, '/open-entry', 'openEntry.reflightAlreadyOpen'), path: detail(1) })

    const r1 = await card(round1)
    await user.click(r1.getByRole('button', { name: `Add reflight group to ${round1}` }))
    await user.click(r1.getByRole('checkbox', { name: 'Tama' }))
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Collided on launch')
    await user.click(r1.getByRole('button', { name: 'Add group' }))
    const group = await r1.findByRole('group', { name: `Reflight group 1 for ${round1}` })
    await user.click(within(group).getByRole('button', { name: `Open reflight entry for Tama in ${round1}` }))
    await user.type(within(group).getByRole('textbox', { name: /Reason/ }), 'Collided on launch')
    await user.click(within(group).getByRole('button', { name: 'Open entry' }))

    expect(await within(group).findByRole('alert')).toHaveTextContent(
      'This pilot already has a reflight entry for that round.',
    )
  }, 20_000)

  it('says a make-up flight can only count for an earlier round', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: refusingPath(fake, '/open-entry', 'openEntry.destinationNotEarlier'), path: detail(2) })

    const r2 = await card(round2)
    await user.click(r2.getByRole('button', { name: `Add reflight group to ${round2}` }))
    await user.click(r2.getByRole('checkbox', { name: 'Aroha' }))
    await user.type(r2.getByRole('textbox', { name: /Reason/ }), 'Launch failure')
    await user.click(r2.getByRole('button', { name: 'Add group' }))
    const group = await r2.findByRole('group', { name: `Reflight group 1 for ${round2}` })
    await user.click(within(group).getByRole('button', { name: `Open reflight entry for Aroha in ${round2}` }))
    await user.click(within(group).getByRole('checkbox', { name: /Flown with a later round/ }))
    await user.selectOptions(within(group).getByRole('combobox', { name: 'Counts for round' }), 'Round 1')
    await user.type(within(group).getByRole('textbox', { name: /Reason/ }), 'Flown with Round 3')
    await user.click(within(group).getByRole('button', { name: 'Open entry' }))

    expect(await within(group).findByRole('alert')).toHaveTextContent(
      'A make-up flight can only count for an earlier round of the same task.',
    )
  }, 20_000)

  it('says two pilots can’t share a spot, though the form let it through', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({ respond: refusingPath(fake, '/assign-group-spots', 'assignSpots.spotDuplicated'), path: detail(1) })

    const r1 = await card(round1)
    await user.click(r1.getByRole('button', { name: `Add reflight group to ${round1}` }))
    await user.click(r1.getByRole('checkbox', { name: 'Tama' }))
    await user.click(r1.getByRole('checkbox', { name: 'Mere' }))
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Collided on launch')
    await user.click(r1.getByRole('button', { name: 'Add group' }))
    const group = await r1.findByRole('group', { name: `Reflight group 1 for ${round1}` })
    await user.click(within(group).getByRole('button', { name: `Assign spots in reflight group for ${round1}` }))
    await user.type(within(group).getByRole('textbox', { name: 'Spot for Tama' }), '1')
    await user.type(within(group).getByRole('textbox', { name: 'Spot for Mere' }), '2')
    await user.click(within(group).getByRole('button', { name: 'Assign spots' }))

    expect(await within(group).findByRole('alert')).toHaveTextContent('Two pilots have the same spot.')
  }, 20_000)

  it('says the class already decides which score counts, when a ruling is refused', async () => {
    const user = userEvent.setup()
    const fake = engine()
    renderApp({
      respond: refusingPath(fake, '/record-reflight-ruling', 'recordReflightRuling.classRuleSpeaks'),
      path: detail(1),
    })

    const r1 = await card(round1)
    await user.click(r1.getByRole('button', { name: `Record reflight ruling for ${round1}` }))
    await user.selectOptions(r1.getByRole('combobox', { name: 'Pilot' }), 'k-tama')
    await user.type(r1.getByRole('textbox', { name: /Reason/ }), 'Both flights were valid')
    await user.click(r1.getByRole('button', { name: 'Record ruling' }))

    expect(await r1.findByRole('alert')).toHaveTextContent('The class rules already say which score counts')
  }, 20_000)
})
