import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, TASK_CATALOGUE, type FakeCompetition, type FakePerson } from '../test/fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
const kiri: FakePerson = { id: 'p-kiri', name: 'Kiri', email: 'kiri@example.org', roles: [] }
const mere: FakePerson = { id: 'p-mere', name: 'Mere', email: 'mere@example.org', roles: [] }

const field = [tama, aroha, kiri, mere].map((person, i) => ({
  id: `k-${person.name.toLowerCase()}`,
  personId: person.id,
  number: i + 1,
  withdrawnAt: null,
}))

function engine(competition: Partial<FakeCompetition> = {}) {
  return new FakeEngine(pete, {
    people: [tama, aroha, kiri, mere],
    competitions: [{ id: 'c-1', name: 'Club day', competitors: field, ...competition }],
  })
}

const drawn: FakeCompetition['phase'] = {
  status: 'drawn',
  rounds: [
    { taskRef: 'F5J', groups: [['k-tama', 'k-aroha'], ['k-kiri', 'k-mere']] },
    { taskRef: 'F5J', groups: [['k-aroha', 'k-kiri'], ['k-mere', 'k-tama']] },
  ],
}

const drawPath = '/competitions/c-1/organise/draw'

describe('making the draw', () => {
  it('draws a fixed-task class in one command, with no task choices', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText('Every round flies Thermal duration.')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: 'Rounds' }), '3')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByText('Waiting for your decision')).toBeInTheDocument()
    expect(fake.commands).toEqual(['POST /draw-phase'])
    expect(fake.calls.find((c) => c.path === '/draw-phase')?.body).toEqual({
      competitionId: { value: 'c-1' },
      rounds: 3,
    })
    expect(screen.getByRole('list', { name: 'Round 1, group 1' })).toHaveTextContent('#1 Tama#2 Aroha')
  })

  it('asks for a task each round where the class leaves the choice open', async () => {
    const fake = engine({ classPhase: TASK_CATALOGUE })
    renderApp({ respond: fake.respond, path: drawPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '2')
    const draw = screen.getByRole('button', { name: 'Draw' })
    expect(draw).toBeDisabled()

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Round 1' }), 'Last flight')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Round 2' }), 'All up, last down')
    await userEvent.click(draw)

    await screen.findByText('Waiting for your decision')
    expect(fake.calls.find((c) => c.path === '/draw-phase')?.body).toEqual({
      competitionId: { value: 'c-1' },
      rounds: 2,
      taskRefs: ['A', 'C'],
    })
  })

  it('shows the warnings the engine drew with, from the phase', async () => {
    const fake = engine({
      drawWarnings: [{ code: 'drawPhase.fieldTooSmall', message: 'Round 1: the field is smaller than the minimum.' }],
    })
    renderApp({ respond: fake.respond, path: drawPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByText('SoarScore drew this with warnings')).toBeInTheDocument()
    expect(screen.getByText('Round 1: the field is smaller than the minimum.')).toBeInTheDocument()
  })

  it('explains a class value that has to be chosen first', async () => {
    renderApp({ respond: engine({ parameterUnbound: true }).respond, path: drawPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "The class needs a value chosen before it can be drawn. Round 1 ('F5J'): parameter 'groupSize' has no value.",
    )
  })
})

describe('reviewing the draw', () => {
  it('shows how evenly pairs meet, from the draw matrix', async () => {
    renderApp({ respond: engine({ phase: drawn }).respond, path: drawPath })

    expect(
      await screen.findByText('Each pair of competitors meets between 0 and 2 times in the same group, 1.0 on average.'),
    ).toBeInTheDocument()
    const table = screen.getByRole('table', { name: 'How often pairs meet' })
    // A heading row, then one per meeting count some pair has (none meets 0 times).
    expect(within(table).getAllByRole('row')).toHaveLength(3)
  })

  it('says when no protection groups are set up, without asking for diagnostics', async () => {
    const fake = engine({ phase: drawn })
    renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText(/No protection groups are set up/)).toBeInTheDocument()
    expect(fake.calls.some((c) => c.path === '/draw-diagnostics')).toBe(false)
  })

  it('names protected pairs the draw put together', async () => {
    renderApp({
      respond: engine({
        phase: drawn,
        protectionGroups: [{ id: { value: 'pg-1' }, name: 'Taupō MAC' }],
        violations: [{ roundOrdinal: 1, groupOrdinal: 2, competitorA: 'k-kiri', competitorB: 'k-mere' }],
      }).respond,
      path: drawPath,
    })

    expect(await screen.findByText('Protected pairs drawn together')).toBeInTheDocument()
    expect(screen.getByText('Round 1, group 2: #3 Kiri and #4 Mere')).toBeInTheDocument()
  })
})

describe('deciding', () => {
  it('accepts only after confirming, which closes entries on the setup page', async () => {
    const fake = engine({ phase: drawn })
    const { router } = renderApp({ respond: fake.respond, path: drawPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Accept…' }))
    expect(fake.commands).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Yes, accept' }))

    expect(await screen.findByText('Accepted')).toBeInTheDocument()
    expect(fake.commands).toEqual(['POST /accept-draw'])

    await router.navigate({ to: '/competitions/$competitionId/organise', params: { competitionId: 'c-1' } })
    expect(await screen.findByText('Entries are closed')).toBeInTheDocument()
    expect(screen.getByText('Accepted. Scores can be entered.')).toBeInTheDocument()
  })

  it('rejects with a reason, then offers the draw form again', async () => {
    const fake = engine({ phase: drawn })
    renderApp({ respond: fake.respond, path: drawPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Reject…' }))
    const reject = screen.getByRole('button', { name: 'Reject the draw' })
    expect(reject).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: /Why/ }), 'Kiri and Mere fly together twice')
    await userEvent.click(reject)

    expect(await screen.findByRole('textbox', { name: 'Rounds' })).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/reject-draw')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      reason: 'Kiri and Mere fly together twice',
    })
  })

  it('explains that a draw with scores against it can no longer be rejected', async () => {
    renderApp({
      respond: engine({ phase: { ...drawn!, status: 'accepted' }, entriesExist: true }).respond,
      path: drawPath,
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Reject…' }))
    await userEvent.type(screen.getByRole('textbox', { name: /Why/ }), 'Wrong rounds')
    await userEvent.click(screen.getByRole('button', { name: 'Reject the draw' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Scores have already been entered against this draw, so it can no longer be rejected.',
    )
  })
})

describe('the draw on the setup page', () => {
  it('links to making the draw before there is one', async () => {
    const { router } = renderApp({ respond: engine().respond, path: '/competitions/c-1/organise' })

    await userEvent.click(await screen.findByRole('link', { name: 'Make the draw' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(drawPath))
  })

  it('is for organisers only', async () => {
    renderApp({
      respond: new FakeEngine(tama, { competitions: [{ id: 'c-1', name: 'Club day' }] }).respond,
      path: drawPath,
    })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })
})
