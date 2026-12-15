// The Score cards page (score-cards-print.md WI-3), over the fake engine.

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from '../test/app'
import { DURATION_METRICS, FakeEngine, type FakePerson, type FakePhase } from '../test/fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
const kiri: FakePerson = { id: 'p-kiri', name: 'Kiri', email: 'kiri@example.org', roles: [] }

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
    { taskRef: 'F5J', groups: [['k-tama'], ['k-aroha']] },
  ],
})

function engine(phase: FakePhase = accepted(), me: FakePerson = pete) {
  return new FakeEngine(me, {
    people: [pete, tama, aroha, kiri].filter((p) => p.id !== me.id),
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: field(),
        phase,
        classPhase: { tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS }], penalties: [] },
      },
    ],
  })
}

const cards = '/competitions/c-1/organise/cards'

afterEach(() => vi.restoreAllMocks())

describe('Score cards', () => {
  it('shows a card for each pilot in each task-round, in pilot order', async () => {
    renderApp({ respond: engine().respond, path: cards })

    const articles = await screen.findAllByRole('article')
    expect(articles.map((a) => a.getAttribute('aria-label'))).toEqual([
      expect.stringMatching(/^Tama.*round 1/),
      expect.stringMatching(/^Tama.*round 2/),
      expect.stringMatching(/^Aroha.*round 1/),
      expect.stringMatching(/^Aroha.*round 2/),
    ])
    expect(screen.getByText(/4 cards on 1 sheet of A4 landscape/)).toBeInTheDocument()
  })

  it('writes the card from the class definition: task, group, columns and a QR code', async () => {
    renderApp({ respond: engine().respond, path: cards })

    const card = (await screen.findAllByRole('article'))[0]!
    expect(within(card).getByText('Thermal duration')).toBeInTheDocument()
    expect(within(card).getByText('Group 1')).toBeInTheDocument()
    expect(within(card).getByText(/^Club day · .* · /)).toBeInTheDocument()
    expect(within(card).getByText('Working time 10:00.')).toBeInTheDocument()
    expect(
      within(card)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Flt', 'Flight time (s)', 'Landing distance (m)', 'Overfly seconds (s)', 'Touched by competitor'])
    expect(within(card).getByRole('img', { name: /Opens Tama's round 1/ })).toBeInTheDocument()
  })

  it('narrows to one pilot and packs eight a sheet', async () => {
    renderApp({ respond: engine().respond, path: cards })
    await screen.findAllByRole('article')

    await userEvent.click(screen.getByRole('combobox', { name: 'Pilot' }))
    await userEvent.click(await screen.findByRole('option', { name: '2 Aroha' }))
    expect(screen.getAllByRole('article')).toHaveLength(2)

    await userEvent.click(screen.getByLabelText('8 (4 × 2)'))
    expect(screen.getByRole('region', { name: 'Sheet 1' })).toHaveClass('score-sheet--eight')
  })

  it('prints through the browser, and sends no command', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined)
    const fake = engine()
    renderApp({ respond: fake.respond, path: cards })

    await userEvent.click(await screen.findByRole('button', { name: 'Print 4 cards' }))
    expect(print).toHaveBeenCalledOnce()
    expect(fake.commands).toEqual([])
  })

  it('says to accept the draw first when there are no cards', async () => {
    renderApp({ respond: engine({ status: 'drawn', rounds: accepted().rounds }).respond, path: cards })
    expect(await screen.findByText('No cards yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Print/ })).not.toBeInTheDocument()
  })

  it('is for organisers', async () => {
    renderApp({ respond: engine(accepted(), tama).respond, path: cards })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
  })
})
