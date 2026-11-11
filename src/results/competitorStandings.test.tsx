import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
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
    {
      taskRef: 'F5J',
      groups: [
        ['k-tama', 'k-aroha'],
        ['k-kiri', 'k-mere'],
      ],
    },
  ],
})

const standings: FakeCompetition['standings'] = [
  { competitorId: 'k-kiri', score: 1979.1873141724479, placing: 1 },
  { competitorId: 'k-tama', score: 1000, placing: 2 },
  { competitorId: 'k-aroha', score: 1000, placing: 2 },
]

const finalisation: Schema<'Finalisation'> = {
  scope: 'Competition',
  revision: 1,
  by: 'Pete',
  at: '2026-10-04T10:00:00Z',
  declaredResults: [
    { competitorRef: { value: 'k-kiri' }, aggregate: 1979.1873141724479, placing: 1, promoted: false },
    { competitorRef: { value: 'k-tama' }, aggregate: 1000, placing: 2, promoted: false },
    { competitorRef: { value: 'k-aroha' }, aggregate: 1000, placing: 2, promoted: false },
  ],
}

const teamStandings: Schema<'TeamStandingsView'> = {
  derived: {
    standings: [
      {
        teamRef: { value: 't-blue' },
        name: 'Blue',
        total: 5000,
        placing: 1,
        placingSum: 1,
        bestIndividualPlacing: 1,
        contributors: [{ competitorRef: { value: 'k-tama' }, score: 1000, placing: 2 }],
        members: [],
      },
      {
        teamRef: { value: 't-red' },
        name: 'Red',
        total: 4000,
        placing: 2,
        placingSum: 2,
        bestIndividualPlacing: 2,
        contributors: [],
        members: [],
      },
    ],
    method: 'SumOfBest',
    sourceClassification: 'Individual',
  },
  declared: null,
}

function engine(competition: Partial<FakeCompetition> = {}, me: FakePerson = tama) {
  return new FakeEngine(me, {
    people: [tama, aroha, kiri, mere].filter((person) => person.id !== me.id),
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: field(),
        phase: accepted(),
        capturePolicy: { mode: 'CompetitorsOnly', capturers: [] },
        standings,
        ...competition,
      },
    ],
  })
}

const standingsPath = '/competitions/c-1/standings'

describe('the competitor Standings (competitor-draw-and-standings.md WI-4, WI-5)', () => {
  it('pins the person’s place, the live field size and their total', async () => {
    renderApp({ respond: engine().respond, path: standingsPath })

    expect(await screen.findByRole('button', { name: /You: =2nd of 4 · 1000/ })).toBeInTheDocument()
  })

  it('marks a shared place as "=2" and says no result is not zero', async () => {
    renderApp({ respond: engine().respond, path: standingsPath })

    const table = await screen.findByRole('table', { name: 'Standings' })
    const tamaRow = within(table)
      .getAllByRole('row')
      .find((row) => within(row).queryByText(/Tama/) !== null)!
    expect(within(tamaRow).getAllByRole('cell')[0]).toHaveTextContent('=2')
    const mereRow = within(table)
      .getAllByRole('row')
      .find((row) => within(row).queryByText(/Mere/) !== null)!
    expect(within(mereRow).getByText('No result yet')).toBeInTheDocument()
  })

  it('shows Provisional while unfinalised, and the finalised line after', async () => {
    renderApp({ respond: engine().respond, path: standingsPath })
    expect(await screen.findByText('Provisional')).toBeInTheDocument()

    cleanup()
    renderApp({ respond: engine({ finalisations: [finalisation] }).respond, path: standingsPath })
    expect(await screen.findByText(/Finalised .* by Pete\./)).toBeInTheDocument()
  })

  it('annotates a pending tie with what will settle it', async () => {
    renderApp({
      respond: engine({
        pendingTies: [{ competitorIds: ['k-tama', 'k-aroha'], sharedPlace: 2, directive: { $kind: 'tiebreakFlyoff' } }],
      }).respond,
      path: standingsPath,
    })

    // The tie names both pilots, so both rows carry it.
    expect(await screen.findAllByText('Tie for =2, to be settled by a fly-off')).toHaveLength(2)
  })

  it('counts the field without the withdrawn in the pinned bar', async () => {
    const fake = engine()
    const mereCompetitor = fake.firstCompetition.competitors!.find((c) => c.id === 'k-mere')!
    mereCompetitor.withdrawnAt = '2026-10-03T01:00:00Z'
    renderApp({ respond: fake.respond, path: standingsPath })

    expect(await screen.findByRole('button', { name: /You: =2nd of 3/ })).toBeInTheDocument()
  })

  it('links each row to the pilot’s breakdown', async () => {
    renderApp({ respond: engine().respond, path: standingsPath })

    expect(await screen.findByRole('link', { name: 'Tama (you)' })).toHaveAttribute(
      'href',
      '/competitions/c-1/results/pilot/k-tama',
    )
    expect(screen.getByRole('link', { name: 'Kiri' })).toHaveAttribute('href', '/competitions/c-1/results/pilot/k-kiri')
  })

  it('tells someone not entered that there’s no standing of theirs', async () => {
    renderApp({ respond: engine({}, pete).respond, path: standingsPath })

    expect(await screen.findByText('No standing for you here')).toBeInTheDocument()
  })

  it('reads a score refusal as the waiting notice, and an auth refusal as a load failure', async () => {
    renderApp({ respond: engine({ scoreRefusal: 'score.reflightRequiresRuling' }).respond, path: standingsPath })
    expect(await screen.findByText('Waiting on a ruling')).toBeInTheDocument()

    cleanup()
    renderApp({ respond: engine({ scoreRefusal: 'auth.notAuthenticated' }).respond, path: standingsPath })
    expect(await screen.findByText(/Your sign-in has expired/)).toBeInTheDocument()
  })

  it('offers the team toggle only when the person is in a scoring team, and follows it', async () => {
    const fake = engine({
      scoringTeamMemberships: [{ competitorRef: { value: 'k-tama' }, teamRef: { value: 't-blue' }, contributes: true }],
      teamStandings,
    })
    renderApp({ respond: fake.respond, path: standingsPath })

    await userEvent.click(await screen.findByRole('radio', { name: 'Teams' }))
    expect(await screen.findByRole('button', { name: /Your team: 1st of 2 · 5000/ })).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'Team standings' })
    expect(within(table).getByText('Blue (your team)')).toBeInTheDocument()
  })
})
