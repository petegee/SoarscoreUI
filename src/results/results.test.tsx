import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Schema } from '../api/client'
import { renderApp, type Respond } from '../test/app'
import { FakeEngine, DURATION_METRICS, type FakeCompetition, type FakePerson, type FakePhase } from '../test/fakeEngine'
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

// The engine's standings, in no particular order, as it sends them.
const standings: FakeCompetition['standings'] = [
  { competitorId: 'k-aroha', score: 1000, placing: 2 },
  { competitorId: 'k-kiri', score: 1979.1873141724479, placing: 1 },
  { competitorId: 'k-tama', score: 1000, placing: 2 },
]

function engine(competition: Partial<FakeCompetition> = {}, me: FakePerson = pete) {
  return new FakeEngine(me, {
    people: [pete, tama, aroha, kiri, mere].filter((p) => p.id !== me.id),
    competitions: [{ id: 'c-1', name: 'Club day', competitors: field(), phase: accepted(), standings, ...competition }],
  })
}

const results = '/competitions/c-1/results'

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
const round1 = '/competitions/c-1/results/0/1/1'

/** Each standings row as [place, pilot and notes, score]. */
async function standingsRows() {
  const table = await screen.findByRole('table', { name: 'Standings' })
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    )
}

describe('the standings', () => {
  it('lists pilots in the engine’s placing order, shared places marked, scores shown to 2 decimals', async () => {
    renderApp({ respond: engine().respond, path: results })

    expect(await standingsRows()).toEqual([
      ['1', 'Kiri', '1979.19'],
      ['=2', 'Tama', '1000'],
      ['=2', 'Aroha', '1000'],
      ['', 'Mere', 'No result yet'],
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
    at(fake.firstCompetition.competitors!, 3).withdrawnAt = '2026-10-03T01:00:00Z'
    renderApp({ respond: fake.respond, path: results })

    expect(await standingsRows()).toEqual([
      ['1', 'Kiri', '1979.19'],
      ['DSQ', 'TamaDisqualified', '1500'],
      ['', 'Aroha', 'No result yet'],
      ['', 'Mere', 'Withdrawn'],
    ])
  })

  it('says when there are no results yet', async () => {
    renderApp({ respond: engine({ standings: [] }).respond, path: results })
    expect(await screen.findByText('No results yet. Standings appear once scores are entered.')).toBeInTheDocument()
  })

  it('annotates a tie that is waiting to be settled', async () => {
    const fake = engine({
      pendingTies: [{ competitorIds: ['k-tama', 'k-aroha'], sharedPlace: 2, directive: { $kind: 'tiebreakFlyoff' } }],
    })
    renderApp({ respond: fake.respond, path: results })

    const rows = await standingsRows()
    expect(at(at(rows, 1), 1)).toBe('TamaTie for =2, to be settled by a fly-off')
    expect(at(at(rows, 2), 1)).toBe('ArohaTie for =2, to be settled by a fly-off')
    expect(at(at(rows, 0), 1)).toBe('Kiri')
  })

  it('re-reads every 20 s on a phone or laptop', async () => {
    const { queryClient } = renderApp({ respond: engine().respond, path: results })
    await standingsRows()
    const interval = () =>
      (
        queryClient.getQueryCache().find({ queryKey: ['competition-result', 'c-1'] })?.options as {
          refetchInterval?: number
        }
      ).refetchInterval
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
          (
            queryClient.getQueryCache().find({ queryKey: ['competition-result', 'c-1'] })?.options as {
              refetchInterval?: number
            }
          ).refetchInterval,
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
    expect(notice).toHaveTextContent('To fix it: Record a reflight ruling for the pilot named, on the day board')
    expect(notice).toHaveTextContent('SoarScore says: Task-round 0.1.1 needs a reflight ruling.')
    expect(within(notice).getByRole('link', { name: 'Open the day board' })).toHaveAttribute(
      'href',
      '/competitions/c-1/organise/day',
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

  // organiser-day-board.md WI-7: each fix the day board built is linked to.
  it('sends an organiser to the day board to re-record an unanchored penalty', async () => {
    renderApp({ respond: engine({ scoreRefusal: 'score.zeroEffectUnanchored' }).respond, path: results })
    const notice = await screen.findByRole('group', { name: 'Waiting on the organiser' })
    expect(within(notice).getByRole('link', { name: 'Open the day board' })).toHaveAttribute(
      'href',
      '/competitions/c-1/organise/day',
    )
  })

  it('sends an organiser to Score to annul an entry that shouldn’t be there', async () => {
    renderApp({ respond: engine({ scoreRefusal: 'score.reflightShapeUnsupported' }).respond, path: results })
    const notice = await screen.findByRole('group', { name: 'Waiting on the organiser' })
    expect(notice).toHaveTextContent("To fix it: Open that pilot's page in the task-round and annul the entry")
    expect(within(notice).getByRole('link', { name: 'Open Score' })).toHaveAttribute('href', '/competitions/c-1/score')
  })

  it('tells an organiser which parameter is missing by label', async () => {
    renderApp({
      respond: engine({
        parameters: [{ name: 'groupSize', label: 'Pilots per group' }],
        scoreRefusal: 'scoreTaskRound.parameterUnbound',
        scoreRefusalDetail: "Round 1 ('F5J'): parameter 'groupSize' has no value.",
      }).respond,
      path: round1,
    })

    const notice = await screen.findByRole('group', { name: 'Not set up yet' })
    expect(notice).toHaveTextContent("SoarScore says: Round 1 ('F5J'): parameter 'Pilots per group' has no value.")
  })
})

describe('settling a pending tie', () => {
  const flyoff = () => ({
    pendingTies: [
      { competitorIds: ['k-tama', 'k-aroha'], sharedPlace: 2, directive: { $kind: 'tiebreakFlyoff' as const } },
    ],
  })

  it('records the outcome with the engine’s directive, the places and the reason, then re-reads the standings', async () => {
    const user = userEvent.setup()
    const fake = engine(flyoff())
    renderApp({ respond: fake.respond, path: results })

    const ties = within(await screen.findByRole('region', { name: 'Ties to settle' }))
    expect(ties.getByText('Tie for =2: Tama, Aroha, to be settled by a fly-off.')).toBeInTheDocument()
    await user.click(ties.getByRole('button', { name: 'Record the outcome of the tie for =2' }))
    await user.click(ties.getByRole('button', { name: 'Record outcome' }))
    expect(ties.getByRole('alert')).toHaveTextContent('Give each pilot a place.')

    await user.selectOptions(ties.getByRole('combobox', { name: 'Tama' }), '2')
    await user.selectOptions(ties.getByRole('combobox', { name: 'Aroha' }), '1')
    await user.type(ties.getByRole('textbox', { name: /Reason/ }), 'Aroha won the fly-off')
    const standingsReads = fake.calls.filter((c) => c.path === '/competition-result').length
    await user.click(ties.getByRole('button', { name: 'Record outcome' }))

    await waitFor(() => expect(screen.queryByRole('region', { name: 'Ties to settle' })).not.toBeInTheDocument())
    const sent = fake.calls.filter((c) => c.method === 'POST' && c.path === '/record-tie-break-outcome')
    expect(sent.map((c) => c.body)).toEqual([
      {
        competitionRef: { value: 'c-1' },
        phaseOrdinal: 0,
        directive: { $kind: 'tiebreakFlyoff' },
        placings: [
          { competitorRef: { value: 'k-tama' }, placeInGroup: 2 },
          { competitorRef: { value: 'k-aroha' }, placeInGroup: 1 },
        ],
        reason: 'Aroha won the fly-off',
        by: 'Pete',
      },
    ])
    expect(fake.calls.filter((c) => c.path === '/competition-result').length).toBeGreaterThan(standingsReads)
  })

  it('explains the engine’s refusal of places that don’t number from 1', async () => {
    const user = userEvent.setup()
    renderApp({ respond: engine(flyoff()).respond, path: results })

    const ties = within(await screen.findByRole('region', { name: 'Ties to settle' }))
    await user.click(ties.getByRole('button', { name: 'Record the outcome of the tie for =2' }))
    await user.selectOptions(ties.getByRole('combobox', { name: 'Tama' }), '2')
    await user.selectOptions(ties.getByRole('combobox', { name: 'Aroha' }), '2')
    await user.type(ties.getByRole('textbox', { name: /Reason/ }), 'Fly-off')
    await user.click(ties.getByRole('button', { name: 'Record outcome' }))

    expect(await ties.findByRole('alert')).toHaveTextContent('Places start at 1.')
  })

  it.each([
    ['auth.forbidden', 403, 'Only organisers can do this.'],
    ['recordTieBreakOutcome.directiveNotStated', 400, "The class doesn't settle this tie that way"],
  ])('explains the engine’s %s refusal', async (code, status, words) => {
    const user = userEvent.setup()
    const fake = engine(flyoff())
    renderApp({ respond: refusing(fake, '/record-tie-break-outcome', code, status), path: results })

    const ties = within(await screen.findByRole('region', { name: 'Ties to settle' }))
    await user.click(ties.getByRole('button', { name: 'Record the outcome of the tie for =2' }))
    await user.selectOptions(ties.getByRole('combobox', { name: 'Tama' }), '1')
    await user.selectOptions(ties.getByRole('combobox', { name: 'Aroha' }), '2')
    await user.type(ties.getByRole('textbox', { name: /Reason/ }), 'Fly-off')
    await user.click(ties.getByRole('button', { name: 'Record outcome' }))

    expect(await ties.findByRole('alert')).toHaveTextContent(words)
  })

  it('isn’t offered to a viewer who isn’t an organiser', async () => {
    renderApp({ respond: engine(flyoff(), tama).respond, path: results })
    await standingsRows()
    expect(screen.queryByRole('region', { name: 'Ties to settle' })).not.toBeInTheDocument()
  })
})

describe('after finalisation', () => {
  const finalisation = (
    declared: { competitorId: string; aggregate: number; placing: number }[],
  ): Schema<'Finalisation'> => ({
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
    expect((await standingsRows())[0]).toEqual(['1', 'Kiri', '1979.19'])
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
      ['1', 'KiriDeclared 2 with 1979.19', '1979.19'],
      ['=2', 'TamaDeclared 1 with 1980', '1000'],
      ['=2', 'ArohaDeclared 3 with 1000', '1000'],
      ['', 'Mere', 'No result yet'],
    ])
  })
})

describe('finalising', () => {
  it('offers an organiser the finalise step while provisional, and declares with their name', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: results })

    await standingsRows()
    await userEvent.click(await screen.findByRole('button', { name: 'Finalise…' }))
    expect(await screen.findByRole('group', { name: 'Finalise this competition?' })).toBeInTheDocument()
    expect(fake.commands).toEqual([])

    await userEvent.click(screen.getByRole('button', { name: 'Yes, finalise' }))

    expect(fake.calls.find((c) => c.path === '/finalise-competition')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      by: 'Pete',
    })
    expect(await screen.findByText(/^Finalised .* by Pete\.$/)).toBeInTheDocument()
  })

  it('shows no finalise step to a viewer', async () => {
    renderApp({ respond: engine({}, tama).respond, path: results })
    await standingsRows()
    expect(screen.getByText('Provisional')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Finalise…' })).not.toBeInTheDocument()
  })

  it('shows no finalise step once finalised', async () => {
    const declared = (competitorId: string, aggregate: number, placing: number) => ({
      competitorRef: { value: competitorId },
      aggregate,
      placing,
      promoted: false,
    })
    const finalised = engine({
      finalisations: [
        {
          scope: 'Competition',
          revision: 1,
          by: 'Pete',
          at: '2026-10-04T05:00:00Z',
          declaredResults: [
            declared('k-kiri', 1979.1873141724479, 1),
            declared('k-tama', 1000, 2),
            declared('k-aroha', 1000, 2),
          ],
        },
      ],
    })
    renderApp({ respond: finalised.respond, path: results })
    expect(await screen.findByText(/^Finalised .* by Pete\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Finalise…' })).not.toBeInTheDocument()
  })

  it('explains when not enough has been flown to declare', async () => {
    const fake = engine({ finaliseRefusal: 'finalise.notEnoughRounds' })
    renderApp({ respond: fake.respond, path: results })

    await standingsRows()
    await userEvent.click(await screen.findByRole('button', { name: 'Finalise…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, finalise' }))

    expect(await screen.findByText(/Rounds have not all been marked Complete/)).toBeInTheDocument()
    expect(screen.queryByText(/^Finalised /)).not.toBeInTheDocument()
  })

  it('completes every open round and then declares, from beside Yes, finalise', async () => {
    const fake = engine({ finaliseRequiresComplete: true })
    renderApp({ respond: fake.respond, path: results })

    await standingsRows()
    await userEvent.click(await screen.findByRole('button', { name: 'Finalise…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, finalise' }))

    const completeAll = await screen.findByRole('button', { name: 'Complete all rounds' })
    await userEvent.click(completeAll)

    expect(await screen.findByText(/^Finalised .* by Pete\.$/)).toBeInTheDocument()
    expect(fake.commands).toEqual([
      'POST /finalise-competition',
      'POST /complete-task-round',
      'POST /finalise-competition',
    ])
    expect(fake.calls.find((c) => c.path === '/complete-task-round')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      phaseOrdinal: 0,
      roundOrdinal: 1,
      taskRoundOrdinal: 1,
    })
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
      .map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      )
    expect(rows).toEqual([
      ['1', 'KeaCounting: Kiri, Tama', '2979.19'],
      ['2', 'HawksCounting: Aroha', '1000'],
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
    fake.firstCompetition.entries!.push({
      id: 'e-1',
      round: 1,
      groupId: 'g-1-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
    })
    renderApp({ respond: fake.respond, path: results })

    const nav = within(await screen.findByRole('navigation', { name: 'Rounds' }))
    const r1 = nav.getByRole('link', { name: /Round 1 · Task F5J - Thermal duration/ })
    await waitFor(() => expect(r1).toHaveTextContent('3 of 4 not recorded yet'))
    expect(r1).toHaveAttribute('href', round1)
    expect(nav.getByRole('link', { name: /Round 2 · Task F5J - Thermal duration/ })).toHaveTextContent('Complete')
  })

  it('says the draw is waiting to be accepted, without reading what is recorded', async () => {
    const fake = engine({ phase: { ...accepted(), status: 'drawn' } })
    renderApp({ respond: fake.respond, path: results })
    expect(await screen.findAllByText('Draw waiting to be accepted')).toHaveLength(2)
    expect(fake.calls.some((c) => c.path === '/task-round-recording')).toBe(false)
  })
})

describe('detailed view', () => {
  const finalisation = (
    declared: { competitorId: string; aggregate: number; placing: number }[],
  ): Schema<'Finalisation'> => ({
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

  function finalisedWithEntries() {
    const fake = engine({
      finalisations: [
        finalisation([
          { competitorId: 'k-kiri', aggregate: 1979.1873141724479, placing: 1 },
          { competitorId: 'k-tama', aggregate: 1000, placing: 2 },
          { competitorId: 'k-aroha', aggregate: 1000, placing: 2 },
        ]),
      ],
    })
    pushRoundOneEntries(fake)
    return fake
  }

  function pushRoundOneEntries(fake: FakeEngine) {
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
              flightTime: { kind: 'Number', number: 400 },
              landingDistance: { kind: 'Number', number: 2 },
              touchedByCompetitor: { kind: 'Flag', flag: true },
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
          {
            sequence: 1,
            measurements: {
              flightTime: { kind: 'Number', number: 512.25 },
              landingDistance: { kind: 'Number', number: 2 },
            },
          },
        ],
      },
    )
  }

  /** A class scoring the landing through a lookup table, with a penalty definition, and recorded penalties. */
  function finalisedWithLookupAndPenalties() {
    const fake = engine({
      classPhase: {
        tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS, lookups: ['landingDistance'] }],
        rounds: { kind: 'FixedSequence', maxRounds: 20 },
        penalties: [{ infractionType: 'Unsafe flying', effects: [{ effect: 'DeductPoints', points: 30 }] }],
      },
      finalisations: [
        finalisation([
          { competitorId: 'k-kiri', aggregate: 1979.1873141724479, placing: 1 },
          { competitorId: 'k-tama', aggregate: 1000, placing: 2 },
          { competitorId: 'k-aroha', aggregate: 1000, placing: 2 },
        ]),
      ],
      penalties: [
        {
          infractionType: 'Unsafe flying',
          scope: 'Competition',
          by: 'Pete',
          competitorRef: { value: 'k-aroha' },
          taskRound: null,
        },
      ],
    })
    pushRoundOneEntries(fake)
    fake.firstCompetition.entries!.find((e) => e.id === 'e-1')!.penalties = [
      { infractionType: 'Unsafe flying', scope: 'Entry', by: 'Pete' },
    ]
    return fake
  }

  const detailed = '/competitions/c-1/results/detailed'
  const round1Label = 'Round 1 · Task F5J - Thermal duration'
  const round2Label = 'Round 2 · Task F5J - Thermal duration'

  /** Each body row as its cell texts. */
  function tableRows(table: HTMLElement) {
    return within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      )
  }

  it('offers no detailed view while provisional', async () => {
    renderApp({ respond: engine().respond, path: results })
    await screen.findByRole('link', { name: /Round 1 · Task F5J - Thermal duration/ })
    expect(screen.queryByRole('link', { name: 'Detailed view' })).not.toBeInTheDocument()
  })

  it('opens the detailed view on its own page from the results link', async () => {
    renderApp({ respond: finalisedWithEntries().respond, path: results })

    const link = await screen.findByRole('link', { name: 'Detailed view' })
    expect(link).toHaveAttribute('href', detailed)
    await userEvent.click(link)

    expect(await screen.findByRole('table', { name: round1Label })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Standings' })).toHaveAttribute('href', results)
  })

  it('says the detailed results publish at finalisation while provisional', async () => {
    renderApp({ respond: engine().respond, path: detailed })

    expect(await screen.findByText(/published at finalisation/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows one table per round in the final placing order, each with its metrics, raw and normalised scores, and the final total', async () => {
    const fake = finalisedWithEntries()
    renderApp({ respond: fake.respond, path: detailed })

    const first = await screen.findByRole('table', { name: round1Label })
    expect(
      within(first)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual([
      'Place',
      'Pilot',
      'Flight time',
      'Landing distance',
      'Overfly seconds',
      'Raw',
      'Norm',
      'Total',
      'Incidents',
    ])
    expect(tableRows(first)).toEqual([
      ['1', 'Kiri', '—', '—', '—', 'Not recorded', '—', '1979.19', '—'],
      ['=2', 'Tama', '6:40', '2', '—', '402', '1000', '1000', '!'],
      ['=2', 'Aroha', '8:32.25', '2', '—', '514.25', '1000', '1000', '—'],
      ['', 'Mere', '—', '—', '—', 'Not recorded', '—', '—', '—'],
    ])

    const second = await screen.findByRole('table', { name: round2Label })
    expect(tableRows(second)).toEqual([
      ['1', 'Kiri', '—', '—', '—', 'Not recorded', '—', '1979.19', '—'],
      ['=2', 'Tama', '—', '—', '—', 'Not recorded', '—', '1000', '—'],
      ['=2', 'Aroha', '—', '—', '—', 'Not recorded', '—', '1000', '—'],
      ['', 'Mere', '—', '—', '—', 'Not recorded', '—', '—', '—'],
    ])

    await userEvent.click(screen.getByRole('button', { name: 'Incidents for Tama in R1 · F5J' }))
    const incidents = await screen.findByRole('dialog')
    expect(incidents).toHaveTextContent('Incidents — Tama, Round 1 · Task F5J - Thermal duration')
    expect(incidents).toHaveTextContent('Touched by competitor: yes')

    // The recorded values come from one read per task-round, not one per entry.
    expect(fake.calls.filter((c) => c.path === '/entry')).toEqual([])
    expect(fake.calls.filter((c) => c.path === '/task-round-entries').map((c) => c.query.RoundOrdinal)).toEqual([
      '1',
      '2',
    ])
  })

  it('names lookup-scored landing metrics and opens flags and penalties from the incidents button', async () => {
    renderApp({ respond: finalisedWithLookupAndPenalties().respond, path: detailed })

    const first = await screen.findByRole('table', { name: round1Label })
    expect(
      within(first)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual([
      'Place',
      'Pilot',
      'Flight time',
      'Landing distance',
      'Overfly seconds',
      'Raw',
      'Norm',
      'Total',
      'Incidents',
    ])
    expect(tableRows(first)).toEqual([
      ['1', 'Kiri', '—', '—', '—', 'Not recorded', '—', '1979.19', '—'],
      ['=2', 'Tama', '6:40', '2', '—', '402', '1000', '1000', '!'],
      ['=2', 'Aroha', '8:32.25', '2', '—', '514.25', '1000', '1000', '—'],
      ['', 'Mere', '—', '—', '—', 'Not recorded', '—', '—', '—'],
    ])

    const second = await screen.findByRole('table', { name: round2Label })
    expect(tableRows(second)).toEqual([
      ['1', 'Kiri', '—', '—', '—', 'Not recorded', '—', '1979.19', '—'],
      ['=2', 'Tama', '—', '—', '—', 'Not recorded', '—', '1000', '—'],
      ['=2', 'Aroha', '—', '—', '—', 'Not recorded', '—', '1000', '!'],
      ['', 'Mere', '—', '—', '—', 'Not recorded', '—', '—', '—'],
    ])

    await userEvent.click(screen.getByRole('button', { name: 'Incidents for Tama in R1 · F5J' }))
    const tamaIncidents = await screen.findByRole('dialog')
    expect(tamaIncidents).toHaveTextContent('Incidents — Tama, Round 1 · Task F5J - Thermal duration')
    expect(tamaIncidents).toHaveTextContent('Touched by competitor: yes')
    expect(tamaIncidents).toHaveTextContent('Unsafe flying (−30)')
    expect(tamaIncidents).toHaveTextContent('Entry scope')
    expect(tamaIncidents).toHaveTextContent('recorded by Pete')
    await userEvent.keyboard('{Escape}')

    await userEvent.click(screen.getByRole('button', { name: 'Incidents for Aroha in R2 · F5J' }))
    const arohaIncidents = await screen.findByRole('dialog')
    expect(arohaIncidents).toHaveTextContent('Competition')
    expect(arohaIncidents).toHaveTextContent('Unsafe flying (−30)')
  })

  it('shows a conduct ruling with the effect the Contest Director chose and their reason', async () => {
    const fake = finalisedWithLookupAndPenalties()
    fake.firstCompetition.penalties = [
      ...(fake.firstCompetition.penalties ?? []),
      {
        scope: 'TaskRound',
        discretionary: { effect: 'DeductPoints', points: 25 },
        reason: 'Flew over the pits',
        by: 'Pete',
        competitorRef: { value: 'k-tama' },
        taskRound: { phaseOrdinal: 0, roundOrdinal: 1, taskRoundOrdinal: 1 },
      },
    ]
    renderApp({ respond: fake.respond, path: detailed })

    await userEvent.click(await screen.findByRole('button', { name: 'Incidents for Tama in R1 · F5J' }))
    const incidents = await screen.findByRole('dialog')
    expect(incidents).toHaveTextContent('Conduct ruling (−25)')
    expect(incidents).toHaveTextContent('Reason: Flew over the pits')
    expect(incidents).toHaveTextContent('recorded by Pete')
    expect(incidents).toHaveTextContent('Unsafe flying (−30)')
  })

  it('names lookup-scored landing metrics on a task-round’s results too', async () => {
    renderApp({ respond: finalisedWithLookupAndPenalties().respond, path: round1 })

    const group1 = await screen.findByRole('table', { name: 'Group 1' })
    expect(
      within(group1)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Pilot', 'Flight time', 'Landing distance', 'Raw', 'Score'])
    expect(
      within(group1)
        .getAllByRole('row')
        .slice(1)
        .map((row) =>
          within(row)
            .getAllByRole('cell')
            .map((cell) => cell.textContent),
        ),
    ).toEqual([
      ['TamaWinner', '6:40', '2', '402', '1000'],
      ['Aroha', '8:32.25', '2', '514.25', '1000'],
    ])
  })

  it('zebra-shades alternating rounds', async () => {
    renderApp({ respond: finalisedWithEntries().respond, path: detailed })

    const first = await screen.findByRole('table', { name: round1Label })
    const firstPlace = at(within(first).getAllByRole('columnheader'), 0)
    expect(firstPlace.getAttribute('style')).toBeNull()
    const second = await screen.findByRole('table', { name: round2Label })
    expect(at(within(second).getAllByRole('columnheader'), 0).getAttribute('style')).toContain('background')
  })
})

describe('a task-round’s results', () => {
  it('lists each group in draw order with the engine’s scores and its winner, never re-sorted', async () => {
    const fake = engine()
    fake.firstCompetition.entries!.push(
      {
        id: 'e-1',
        round: 1,
        groupId: 'g-1-1',
        competitorId: 'k-aroha',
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
        competitorId: 'k-tama',
        role: 'Original',
        flights: [{ sequence: 1, measurements: { flightTime: { kind: 'Number', number: 400 } } }],
      },
    )
    renderApp({ respond: fake.respond, path: round1 })

    expect(await screen.findByRole('heading', { name: 'Round 1 · Task F5J - Thermal duration' })).toBeInTheDocument()
    expect(screen.getByText('Provisional')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('2 of 4 not recorded yet.')).toBeInTheDocument())

    const group1 = await screen.findByRole('table', { name: 'Group 1' })
    const headers = within(group1)
      .getAllByRole('columnheader')
      .map((cell) => cell.textContent)
    expect(headers).toEqual(['Pilot', 'Flight time', 'Landing distance', 'Raw', 'Score'])
    const rows = within(group1)
      .getAllByRole('row')
      .slice(1)
      .map((row) =>
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent),
      )
    expect(rows).toEqual([
      ['TamaWaiting for landing distance on flight 1', '—', '—', 'No result'],
      ['ArohaWinner', '8:32.25', '2', '514.25', '1000'],
    ])
    const group2 = within(screen.getByRole('table', { name: 'Group 2' }))
    expect(group2.getByRole('row', { name: /Kiri/ })).toHaveTextContent('Not recorded')
    expect(screen.getByRole('link', { name: '← Standings' })).toHaveAttribute('href', results)
  })

  it('says when an organiser has annulled it', async () => {
    const fake = engine()
    at(fake.firstCompetition.phase!.rounds, 0).state = 'Annulled'
    renderApp({ respond: fake.respond, path: round1 })
    expect(await screen.findByRole('group', { name: 'Annulled' })).toHaveTextContent("its scores don't count")
  })

  it('is not found for a task-round the draw doesn’t have', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/results/0/9/1' })
    expect(await screen.findByRole('heading', { name: 'Task-round not found' })).toBeInTheDocument()
  })

  it('lets an organiser complete an open task-round only after confirming', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: round1 })

    expect(await screen.findByRole('button', { name: 'Complete…' })).toBeInTheDocument()
    expect(fake.commands).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Complete…' }))
    expect(await screen.findByRole('group', { name: 'Complete Round 1 · Task F5J - Thermal duration?' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, complete' }))

    expect(fake.calls.find((c) => c.path === '/complete-task-round')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      phaseOrdinal: 0,
      roundOrdinal: 1,
      taskRoundOrdinal: 1,
    })
    expect(await screen.findByText('Complete')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Complete…' })).not.toBeInTheDocument()
  })

  it('offers a viewer no way to complete a task-round', async () => {
    renderApp({ respond: engine({}, tama).respond, path: round1 })
    expect(await screen.findByText('Provisional')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Complete…' })).not.toBeInTheDocument()
  })

  it('steps between neighbouring rounds, disabling the missing end', async () => {
    renderApp({ respond: engine().respond, path: round1 })
    const nav = within(await screen.findByRole('navigation', { name: 'More rounds' }))
    expect(nav.getByRole('link', { name: 'Next →' })).toHaveAttribute('href', '/competitions/c-1/results/0/2/1')
    expect(nav.getByRole('button', { name: '← Previous' })).toBeDisabled()
  })

  it('offers the organiser the way to finalise from the last round once it is complete', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/results/0/2/1' })
    const nav = within(await screen.findByRole('navigation', { name: 'More rounds' }))
    expect(nav.getByRole('link', { name: '← Previous' })).toHaveAttribute('href', round1)
    expect(nav.getByRole('link', { name: 'Finalise…' })).toHaveAttribute('href', '/competitions/c-1/results')
    expect(nav.queryByRole('button', { name: 'Next →' })).not.toBeInTheDocument()
  })

  it('keeps a dead end for a viewer on the last round, and for an organiser while it is still open', async () => {
    renderApp({ respond: engine({}, tama).respond, path: '/competitions/c-1/results/0/2/1' })
    const viewerNav = within(await screen.findByRole('navigation', { name: 'More rounds' }))
    expect(viewerNav.getByRole('button', { name: 'Next →' })).toBeDisabled()
    expect(viewerNav.queryByRole('link', { name: 'Finalise…' })).not.toBeInTheDocument()

    const openLast = engine({
      phase: {
        status: 'accepted',
        rounds: [
          { taskRef: 'F5J', groups: [['k-tama']] },
          { taskRef: 'F5J', groups: [['k-tama']] },
        ],
      },
    })
    renderApp({ respond: openLast.respond, path: '/competitions/c-1/results/0/2/1' })
    const organisers = await screen.findAllByRole('navigation', { name: 'More rounds' })
    const nav = within(at(organisers, organisers.length - 1))
    expect(nav.getByRole('button', { name: 'Next →' })).toBeDisabled()
    expect(nav.queryByRole('link', { name: 'Finalise…' })).not.toBeInTheDocument()
  })
})
