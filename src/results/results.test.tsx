import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, type FakeCompetition, type FakePerson, type FakePhase } from '../test/fakeEngine'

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
    { taskRef: 'F5J', groups: [['k-tama', 'k-aroha'], ['k-kiri', 'k-mere']] },
    { taskRef: 'F5J', groups: [['k-aroha', 'k-kiri'], ['k-mere', 'k-tama']], state: 'Complete' },
  ],
})

// The engine's standings, in no particular order, as it sends them.
const standings: FakeCompetition['standings'] = [
  { competitorId: 'k-aroha', score: 1000, placing: 2 },
  { competitorId: 'k-kiri', score: 1979.1873141724479, placing: 1 },
  { competitorId: 'k-tama', score: 1000, placing: 2 },
]

function engine(competition: Partial<FakeCompetition> = {}, me: FakePerson = pete) {
  return new FakeEngine(me, {
    people: [pete, tama, aroha, kiri, mere].filter((p) => p.id !== me.id),
    competitions: [
      { id: 'c-1', name: 'Club day', competitors: field(), phase: accepted(), standings, ...competition },
    ],
  })
}

const results = '/competitions/c-1/results'
const round1 = '/competitions/c-1/results/0/1/1'

/** Each standings row as [place, pilot and notes, score]. */
async function standingsRows() {
  const table = await screen.findByRole('table', { name: 'Standings' })
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))
}

describe('the standings', () => {
  it('lists pilots in the engine’s placing order, shared places marked, scores shown to 2 decimals', async () => {
    renderApp({ respond: engine().respond, path: results })

    expect(await standingsRows()).toEqual([
      ['1', '#3 Kiri', '1979.19'],
      ['=2', '#1 Tama', '1000'],
      ['=2', '#2 Aroha', '1000'],
      ['', '#4 Mere', 'No result yet'],
    ])
    expect(screen.getByText('Provisional')).toBeInTheDocument()
    expect(screen.getByText(/^Updated /)).toBeInTheDocument()
  })

  it('puts the disqualified after the placed, and says who has withdrawn', async () => {
    const fake = engine({
      standings: [
        { competitorId: 'k-tama', score: 1500, placing: null, disqualified: true },
        { competitorId: 'k-kiri', score: 1979.1873141724479, placing: 1 },
      ],
    })
    fake.competitions[0].competitors![3].withdrawnAt = '2026-10-03T01:00:00Z'
    renderApp({ respond: fake.respond, path: results })

    expect(await standingsRows()).toEqual([
      ['1', '#3 Kiri', '1979.19'],
      ['DSQ', '#1 TamaDisqualified', '1500'],
      ['', '#2 Aroha', 'No result yet'],
      ['', '#4 Mere', 'Withdrawn'],
    ])
  })

  it('says when there are no results yet', async () => {
    renderApp({ respond: engine({ standings: [] }).respond, path: results })
    expect(await screen.findByText('No results yet. Standings appear once scores are entered.')).toBeInTheDocument()
  })

  it('annotates a tie that is waiting to be settled', async () => {
    const fake = engine({
      pendingTies: [{ competitorIds: ['k-tama', 'k-aroha'], sharedPlace: 2, directive: 'tiebreakFlyoff' }],
    })
    renderApp({ respond: fake.respond, path: results })

    const rows = await standingsRows()
    expect(rows[1][1]).toBe('#1 TamaTie for =2, to be settled by a fly-off')
    expect(rows[2][1]).toBe('#2 ArohaTie for =2, to be settled by a fly-off')
    expect(rows[0][1]).toBe('#3 Kiri')
  })

  it('re-reads every 20 s on a phone or laptop', async () => {
    const { queryClient } = renderApp({ respond: engine().respond, path: results })
    await standingsRows()
    const interval = () =>
      (queryClient.getQueryCache().find({ queryKey: ['competition-result', 'c-1'] })?.options as {
        refetchInterval?: number
      }).refetchInterval
    expect(interval()).toBe(20_000)
  })

  it('re-reads every 5 s on a screen at least 1200 px wide', async () => {
    const matchMedia = window.matchMedia
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      ...matchMedia(query),
      matches: query === '(min-width: 75em)',
    }))
    try {
      const { queryClient } = renderApp({ respond: engine().respond, path: results })
      await standingsRows()
      await waitFor(() =>
        expect(
          (queryClient.getQueryCache().find({ queryKey: ['competition-result', 'c-1'] })?.options as {
            refetchInterval?: number
          }).refetchInterval,
        ).toBe(5_000),
      )
    } finally {
      window.matchMedia = matchMedia
    }
  })
})

describe('a score read refused by design', () => {
  it('tells a viewer what the standings are waiting on', async () => {
    renderApp({ respond: engine({ scoreRefusal: 'score.reflightRequiresRuling' }, tama).respond, path: results })

    const notice = await screen.findByRole('group', { name: 'Waiting on a ruling' })
    expect(notice).toHaveTextContent('the rules leave it to the organiser to say which score counts')
    expect(within(notice).queryByRole('link', { name: 'Open Organise' })).not.toBeInTheDocument()
    expect(screen.queryByText("Couldn't load this")).not.toBeInTheDocument()
  })

  it('tells an organiser what to do, in the engine’s words too, with the way to Organise', async () => {
    renderApp({ respond: engine({ scoreRefusal: 'score.reflightRequiresRuling' }).respond, path: results })

    const notice = await screen.findByRole('group', { name: 'Waiting on a ruling' })
    expect(notice).toHaveTextContent('To fix it: Record a reflight ruling')
    expect(notice).toHaveTextContent('SoarScore says: Task-round 0.1.1 needs a reflight ruling.')
    expect(within(notice).getByRole('link', { name: 'Open Organise' })).toHaveAttribute(
      'href',
      '/competitions/c-1/organise',
    )
  })

  it('shows on a task-round’s results the same way', async () => {
    renderApp({ respond: engine({ scoreRefusal: 'score.zeroEffectUnanchored' }, tama).respond, path: round1 })
    const notice = await screen.findByRole('group', { name: 'Waiting on the organiser' })
    expect(notice).toHaveTextContent("doesn't say which task-round it applies to")
  })

  it('tells a viewer the competition is not fully set up yet, without the parameter', async () => {
    renderApp({
      respond: engine(
        {
          scoreRefusal: 'scoreTaskRound.parameterUnbound',
          scoreRefusalDetail: "Round 1 ('F5J'): parameter 'groupSize' has no value.",
        },
        tama,
      ).respond,
      path: round1,
    })

    const notice = await screen.findByRole('group', { name: 'Not set up yet' })
    expect(notice).toHaveTextContent('The competition is not fully set up yet')
    expect(notice).not.toHaveTextContent('groupSize')
    expect(within(notice).queryByRole('link', { name: 'Open Organise' })).not.toBeInTheDocument()
    expect(screen.queryByText("Couldn't load this")).not.toBeInTheDocument()
  })

  it('tells an organiser which parameter is missing, with the way to Organise', async () => {
    renderApp({
      respond: engine({
        scoreRefusal: 'scoreTaskRound.parameterUnbound',
        scoreRefusalDetail: "Round 1 ('F5J'): parameter 'groupSize' has no value.",
      }).respond,
      path: round1,
    })

    const notice = await screen.findByRole('group', { name: 'Not set up yet' })
    expect(notice).toHaveTextContent('To fix it: Bind a value for the missing parameter')
    expect(notice).toHaveTextContent("SoarScore says: Round 1 ('F5J'): parameter 'groupSize' has no value.")
    expect(within(notice).getByRole('link', { name: 'Open Organise' })).toHaveAttribute(
      'href',
      '/competitions/c-1/organise',
    )
  })
})

describe('after finalisation', () => {
  const finalisation = (declared: { competitorId: string; aggregate: number; placing: number }[]) => ({
    scope: 'Competition',
    revision: 1,
    by: 'Pete',
    at: '2026-10-04T05:00:00Z',
    declaredResults: declared.map((d) => ({
      competitorRef: { value: d.competitorId },
      aggregate: d.aggregate,
      placing: d.placing,
      promoted: false,
    })),
  })

  it('says it is finalised, and nothing more while the record still gives the declared results', async () => {
    const fake = engine({
      finalisations: [
        finalisation([
          { competitorId: 'k-kiri', aggregate: 1979.1873141724479, placing: 1 },
          { competitorId: 'k-tama', aggregate: 1000, placing: 2 },
          { competitorId: 'k-aroha', aggregate: 1000, placing: 2 },
        ]),
      ],
    })
    renderApp({ respond: fake.respond, path: results })

    expect(await screen.findByText(/^Finalised .* by Pete\.$/)).toBeInTheDocument()
    expect(screen.queryByText('Provisional')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Changed since finalisation' })).not.toBeInTheDocument()
    expect((await standingsRows())[0]).toEqual(['1', '#3 Kiri', '1979.19'])
  })

  it('shows what was declared beside each result that has changed since, without reconciling', async () => {
    const fake = engine({
      finalisations: [
        finalisation([
          { competitorId: 'k-tama', aggregate: 1980, placing: 1 },
          { competitorId: 'k-kiri', aggregate: 1979.1873141724479, placing: 2 },
          { competitorId: 'k-aroha', aggregate: 1000, placing: 3 },
        ]),
      ],
    })
    renderApp({ respond: fake.respond, path: results })

    expect(await screen.findByRole('group', { name: 'Changed since finalisation' })).toHaveTextContent(
      "3 pilots' results differ from what was declared.",
    )
    expect(await standingsRows()).toEqual([
      ['1', '#3 KiriDeclared 2 with 1979.19', '1979.19'],
      ['=2', '#1 TamaDeclared 1 with 1980', '1000'],
      ['=2', '#2 ArohaDeclared 3 with 1000', '1000'],
      ['', '#4 Mere', 'No result yet'],
    ])
  })
})

describe('team standings', () => {
  it('are shown when team classification is on, with the members who count', async () => {
    const fake = engine({
      teamStandings: {
        derived: {
          method: 'sumOfBest',
          sourceClassification: 'individual',
          standings: [
            {
              teamRef: { value: 't-2' },
              name: 'Hawks',
              total: 1000,
              placing: 2,
              placingSum: 5,
              bestIndividualPlacing: 2,
              contributors: [{ competitorRef: { value: 'k-aroha' }, score: 1000, placing: 2 }],
              members: [],
            },
            {
              teamRef: { value: 't-1' },
              name: 'Kea',
              total: 2979.187314172448,
              placing: 1,
              placingSum: 3,
              bestIndividualPlacing: 1,
              contributors: [
                { competitorRef: { value: 'k-kiri' }, score: 1979.1873141724479, placing: 1 },
                { competitorRef: { value: 'k-tama' }, score: 1000, placing: 2 },
              ],
              members: [],
            },
          ],
        },
        declared: null,
      },
    })
    renderApp({ respond: fake.respond, path: results })

    const table = await screen.findByRole('table', { name: 'Team standings' })
    const rows = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))
    expect(rows).toEqual([
      ['1', 'KeaCounting: #3 Kiri, #1 Tama', '2979.19'],
      ['2', 'HawksCounting: #2 Aroha', '1000'],
    ])
  })

  it('are not shown when there are none', async () => {
    renderApp({ respond: engine().respond, path: results })
    await standingsRows()
    expect(screen.queryByRole('heading', { name: 'Teams' })).not.toBeInTheDocument()
  })

  it('are not shown when a finalisation declared no teams', async () => {
    // As the engine sends it once finalised with team classification off.
    renderApp({ respond: engine({ teamStandings: { derived: null, declared: [] } }).respond, path: results })
    await standingsRows()
    expect(screen.queryByRole('heading', { name: 'Teams' })).not.toBeInTheDocument()
  })
})

describe('how much is recorded', () => {
  it('lists each task-round with how many pilots are still unrecorded, linking to its results', async () => {
    const fake = engine()
    fake.competitions[0].entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
    })
    renderApp({ respond: fake.respond, path: results })

    const nav = within(await screen.findByRole('navigation', { name: 'Rounds' }))
    const r1 = nav.getByRole('link', { name: /Round 1 · Thermal duration/ })
    await waitFor(() => expect(r1).toHaveTextContent('3 of 4 not recorded yet'))
    expect(r1).toHaveAttribute('href', round1)
    expect(nav.getByRole('link', { name: /Round 2 · Thermal duration/ })).toHaveTextContent('Complete')
  })

  it('says the draw is waiting to be accepted, without reading what is recorded', async () => {
    const fake = engine({ phase: { ...accepted(), status: 'drawn' } })
    renderApp({ respond: fake.respond, path: results })
    expect(await screen.findAllByText('Draw waiting to be accepted')).toHaveLength(2)
    expect(fake.calls.some((c) => c.path === '/task-round-recording')).toBe(false)
  })
})

describe('a task-round’s results', () => {
  it('lists each group in draw order with the engine’s scores and its winner, never re-sorted', async () => {
    const fake = engine()
    fake.competitions[0].entries!.push(
      {
        id: 'e-1',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-aroha',
        role: 'Original',
        flights: [
          {
            sequence: 1,
            measurements: { flightTime: { kind: 'Number', number: 512.25 }, landingDistance: { kind: 'Number', number: 2 } },
          },
        ],
      },
      {
        id: 'e-2',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-tama',
        role: 'Original',
        flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
      },
    )
    renderApp({ respond: fake.respond, path: round1 })

    expect(await screen.findByRole('heading', { name: 'Round 1 · Thermal duration' })).toBeInTheDocument()
    expect(screen.getByText('Provisional')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('2 of 4 not recorded yet.')).toBeInTheDocument())

    const group1 = await screen.findByRole('table', { name: 'Group 1' })
    const rows = within(group1)
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))
    expect(rows).toEqual([
      ['#1 TamaWaiting for landing distance on flight 1', 'No result'],
      ['#2 ArohaWinner', '514.25', '1000'],
    ])
    const group2 = within(screen.getByRole('table', { name: 'Group 2' }))
    expect(group2.getByRole('row', { name: /#3 Kiri/ })).toHaveTextContent('Not recorded')
    expect(screen.getByRole('link', { name: '← Standings' })).toHaveAttribute('href', results)
  })

  it('says when an organiser has annulled it', async () => {
    const fake = engine()
    fake.competitions[0].phase!.rounds[0].state = 'Annulled'
    renderApp({ respond: fake.respond, path: round1 })
    expect(await screen.findByRole('group', { name: 'Annulled' })).toHaveTextContent("its scores don't count")
  })

  it('is not found for a task-round the draw doesn’t have', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/results/0/9/1' })
    expect(await screen.findByRole('heading', { name: 'Task-round not found' })).toBeInTheDocument()
  })
})
