import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, type FakeCompetition, type FakePerson, type FakePhase } from '../test/fakeEngine'

const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
const kiri: FakePerson = { id: 'p-kiri', name: 'Kiri', email: 'kiri@example.org', roles: [] }
const mere: FakePerson = { id: 'p-mere', name: 'Mere', email: 'mere@example.org', roles: [] }

const field = () =>
  [tama, aroha, kiri].map((person, i) => ({
    id: `k-${person.name.toLowerCase()}`,
    personId: person.id,
    number: i + 1,
    withdrawnAt: null as string | null,
  }))

const accepted = (): FakePhase => ({
  status: 'accepted',
  rounds: [
    { taskRef: 'F5J', groups: [['k-tama', 'k-aroha']] },
    { taskRef: 'F5J', groups: [['k-tama', 'k-kiri']], state: 'Complete' },
  ],
})

/** Round 2's group scored: Tama and Kiri each have a valid flight. */
const entries = () => [
  {
    id: 'e-1',
    round: 2,
    groupId: 'g-2-1',
    competitorId: 'k-tama',
    role: 'Original' as const,
    flights: [
      {
        sequence: 1,
        measurements: {
          flightTime: { kind: 'Number' as const, number: 512 },
          landingDistance: { kind: 'Number' as const, number: 2 },
        },
      },
    ],
  },
  {
    id: 'e-2',
    round: 2,
    groupId: 'g-2-1',
    competitorId: 'k-kiri',
    role: 'Original' as const,
    flights: [
      {
        sequence: 1,
        measurements: {
          flightTime: { kind: 'Number' as const, number: 400 },
          landingDistance: { kind: 'Number' as const, number: 1 },
        },
      },
    ],
  },
]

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
        entries: entries(),
        ...competition,
      },
    ],
  })
}

const myDraw = '/competitions/c-1/my-draw'

describe('My draw (competitor-draw-and-standings.md WI-3)', () => {
  it('renders the person’s task-rounds in draw order, with group, spot and group-mates', async () => {
    renderApp({ respond: engine().respond, path: myDraw })

    const rows = await screen.findAllByRole('article')
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      'Round 1 - Thermal duration',
      'Round 2 - Thermal duration',
    ])
    expect(within(rows[0]!).getByText('Group 1')).toBeInTheDocument()
    expect(within(rows[0]!).getByText('Aroha (meets once)')).toBeInTheDocument()
  })

  it('hides the completed rounds when the switch is on', async () => {
    renderApp({ respond: engine().respond, path: myDraw })
    await screen.findAllByRole('article')

    await userEvent.click(screen.getByLabelText('Hide completed rounds'))
    const rows = screen.getAllByRole('article')
    expect(rows).toHaveLength(1)
    expect(rows[0]!).toHaveAttribute('aria-label', 'Round 1 - Thermal duration')
  })

  it('shows a completed row’s group result, the person highlighted, linking to the round', async () => {
    renderApp({ respond: engine().respond, path: myDraw })

    const row = await screen.findByRole('article', { name: 'Round 2 - Thermal duration' })
    const table = within(row).getByRole('table', { name: /result/ })
    expect(within(table).getByText('Tama (you)')).toBeInTheDocument()
    expect(within(table).getAllByText('1000')).toHaveLength(2)
    expect(within(table).getByText('Kiri')).toBeInTheDocument()
    expect(within(row).getByRole('link', { name: 'Full round results' })).toHaveAttribute(
      'href',
      '/competitions/c-1/results/0/2/1',
    )
  })

  it('shows a dummy in the group by its label, greyed and reference only, never as a pilot', async () => {
    renderApp({ respond: engine({ scoreDummies: ['Dummy A', 'Dummy B'] }).respond, path: myDraw })

    const row = await screen.findByRole('article', { name: 'Round 2 - Thermal duration' })
    const table = within(row).getByRole('table', { name: /result/ })
    expect(within(table).getByText('Dummy A')).toBeInTheDocument()
    expect(within(table).getByText('Dummy B')).toBeInTheDocument()
    expect(within(table).getAllByText('Reference only')).toHaveLength(2)
    expect(within(table).queryByText('Unknown competitor')).not.toBeInTheDocument()
    expect(within(table).getByText('Tama (you)')).toBeInTheDocument()
  })

  it('shows no result for an open row, and the engine’s state badge', async () => {
    renderApp({ respond: engine().respond, path: myDraw })

    const row = await screen.findByRole('article', { name: 'Round 1 - Thermal duration' })
    expect(within(row).getByText('No result yet.')).toBeInTheDocument()
    expect(within(row).getByText('Drawn')).toBeInTheDocument()
  })

  it('tells someone not entered in the competition that there’s no draw of theirs', async () => {
    renderApp({ respond: engine({}, mere).respond, path: myDraw })

    expect(await screen.findByText('No draw for you here')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See the results' })).toHaveAttribute('href', '/competitions/c-1/results')
  })

  it('reads a score read refused by design in plain words, not a broken row', async () => {
    renderApp({ respond: engine({ scoreRefusal: 'score.reflightRequiresRuling' }).respond, path: myDraw })

    const row = await screen.findByRole('article', { name: 'Round 2 - Thermal duration' })
    expect(within(row).getByText(/A pilot has a reflight/)).toBeInTheDocument()
  })

  it('reads an auth refusal through the load-failure words', async () => {
    renderApp({ respond: engine({ scoreRefusal: 'auth.notAuthenticated' }).respond, path: myDraw })

    const row = await screen.findByRole('article', { name: 'Round 2 - Thermal duration' })
    expect(within(row).getByText(/Your sign-in has expired/)).toBeInTheDocument()
  })
})
