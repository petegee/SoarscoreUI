import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, TASK_CATALOGUE, type FakeClassPhase, type FakeCompetition, type FakePerson } from '../test/fakeEngine'
import { describeGroupSizes, previewGroupSizes, suggestEvenSize } from './draw'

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
    expect(screen.getByRole('list', { name: 'Round 1, group 1' })).toHaveTextContent('TamaAroha')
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

  it('lets the draw go ahead with only before-flying values unbound, saying scoring waits', async () => {
    const fake = engine({ parameters: [{ name: 'nlh', boundAt: 'BeforeFlying' }] })
    renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText(/scoring and results wait until/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Values still needed' })).toBeNull()
    await userEvent.type(screen.getByRole('textbox', { name: 'Rounds' }), '1')
    const draw = screen.getByRole('button', { name: 'Draw' })
    expect(draw).toBeEnabled()
    await userEvent.click(draw)

    expect(await screen.findByText('Waiting for your decision')).toBeInTheDocument()
    expect(fake.commands).toEqual(['POST /draw-phase'])
  })

  it('says a multi-task phase cannot be drawn yet, without sending the command', async () => {
    const fake = engine({
      classPhase: {
        tasks: [
          { code: 'A', name: 'Duration' },
          { code: 'B', name: 'Distance' },
          { code: 'C', name: 'Speed' },
        ],
        rounds: { kind: 'FixedSequence', tasksPerRound: 3 },
      },
    })
    renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText("The draw doesn't support this phase yet")).toBeInTheDocument()
    expect(screen.getByText(/Every round flies 3 tasks/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Rounds' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Draw' })).toBeNull()
    expect(fake.commands).toEqual([])
  })

  it('says a fixed sequence with several tasks cannot be drawn, without sending the command', async () => {
    const fake = engine({
      classPhase: {
        tasks: [
          { code: 'A', name: 'Duration' },
          { code: 'B', name: 'Distance' },
        ],
        rounds: { kind: 'FixedSequence' },
      },
    })
    renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText("The draw doesn't support this phase yet")).toBeInTheDocument()
    expect(screen.getByText(/no rule for choosing within it/)).toBeInTheDocument()
    expect(fake.commands).toEqual([])
  })
})

describe('reviewing the draw', () => {
  it('shows how evenly pairs meet, from the draw matrix', async () => {
    renderApp({ respond: engine({ phase: drawn }).respond, path: drawPath })

    expect(
      await screen.findByText('Each pair of competitors meets between 0 and 1 times in the same group, 0.7 on average.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Meetings per pair' })).toBeInTheDocument()
  })

  it('shows who meets who in a GliderScore-style grid', async () => {
    renderApp({ respond: engine({ phase: drawn }).respond, path: drawPath })

    const matrix = await screen.findByRole('table', { name: 'Meetings per pair' })
    // Four pilots plus the corner header: each row and each column names its pilot.
    expect(within(matrix).getByRole('rowheader', { name: 'Tama' })).toBeInTheDocument()
    expect(within(matrix).getByRole('rowheader', { name: 'Mere' })).toBeInTheDocument()
    expect(within(matrix).getByRole('columnheader', { name: 'Tama' })).toBeInTheDocument()
    expect(within(matrix).getByRole('columnheader', { name: 'Mere' })).toBeInTheDocument()
    // Tama meets Aroha once and never meets Kiri.
    expect(within(matrix).getByTitle('Tama and Aroha meet once')).toHaveTextContent('1')
    expect(within(matrix).getByTitle('Tama and Kiri meet 0 times')).toHaveTextContent('0')
    // The pairs meeting most often are named below the grid.
    expect(screen.getByText(/Meet most often \(1 time\):/)).toHaveTextContent('Aroha and Tama')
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
    expect(screen.getByText('Round 1, group 2: Kiri and Mere')).toBeInTheDocument()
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

  it('saves missing setup values with Save & Draw, then opens the draw', async () => {
    const fake = engine({ parameters: [{ name: 'groupSize' }] })
    const { router } = renderApp({ respond: fake.respond, path: '/competitions/c-1/organise' })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    const saveAndDraw = screen.getByRole('button', { name: 'Save & Draw' })
    expect(saveAndDraw).toBeDisabled()
    await userEvent.type(within(group).getByRole('textbox', { name: 'Value' }), '6')
    expect(saveAndDraw).toBeEnabled()
    await userEvent.click(saveAndDraw)

    await waitFor(() => expect(router.state.location.pathname).toBe(drawPath))
    expect(fake.calls.find((c) => c.path === '/bind-parameter')?.body).toMatchObject({
      parameterName: 'groupSize',
      value: { kind: 'Number', number: 6 },
    })
  })

  it('opens the draw with nothing to save', async () => {
    const fake = engine({ capturePolicy: { mode: 'AnyRegisteredPerson', capturers: [] } })
    const { router } = renderApp({ respond: fake.respond, path: '/competitions/c-1/organise' })

    await userEvent.click(await screen.findByRole('button', { name: 'Save & Draw' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(drawPath))
    expect(fake.commands).toEqual([])
  })

  it('is for organisers only', async () => {
    renderApp({
      respond: new FakeEngine(tama, { competitions: [{ id: 'c-1', name: 'Club day' }] }).respond,
      path: drawPath,
    })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })
})

const SHALL_THREE: FakeClassPhase = {
  tasks: [{ code: 'F3K', name: 'Hand launch', group: { minPerGroup: 3 } }],
  rounds: { kind: 'FixedSequence', maxRounds: 20 },
}

const SHOULD_THREE: FakeClassPhase = {
  tasks: [{ code: 'F3J', name: 'Thermal duration', group: { minPerGroup: 3, minEnforcement: 'Should' } }],
  rounds: { kind: 'FixedSequence', maxRounds: 20 },
}

describe('shaping the draw with a group size', () => {
  it('prefills the class minimum, previews the shape, and sends the size', async () => {
    const fake = engine({ classPhase: SHALL_THREE })
    renderApp({ respond: fake.respond, path: drawPath })

    const size = await screen.findByRole('textbox', { name: 'Group size' })
    expect((size as HTMLInputElement).value).toBe('3')
    expect(screen.getByText('1 group of 4 from 4 competitors.')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.clear(size)
    await userEvent.type(size, '4')
    expect(screen.getByText('1 group of 4 from 4 competitors.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByText('Waiting for your decision')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/draw-phase')?.body).toEqual({
      competitionId: { value: 'c-1' },
      rounds: 1,
      targetGroupSize: 4,
    })
  })

  it('refuses a size below a SHALL minimum, keeping the form', async () => {
    renderApp({ respond: engine({ classPhase: SHALL_THREE }).respond, path: drawPath })

    const size = await screen.findByRole('textbox', { name: 'Group size' })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.clear(size)
    await userEvent.type(size, '2')
    expect(screen.getByText('2 groups: 2 + 2 from 4 competitors.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That size is below the class minimum.')
    expect(screen.getByRole('textbox', { name: 'Rounds' })).toBeInTheDocument()
  })

  it('draws below a SHOULD minimum with a warning the accept step names', async () => {
    renderApp({ respond: engine({ classPhase: SHOULD_THREE }).respond, path: drawPath })

    const size = await screen.findByRole('textbox', { name: 'Group size' })
    expect(screen.getByText(/advisory minimum 3/)).toBeInTheDocument()
    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.clear(size)
    await userEvent.type(size, '2')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByText('SoarScore drew this with warnings')).toBeInTheDocument()
    expect(screen.getByText(/smaller than the class's SHOULD-level minimum/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Accept…' }))
    expect(screen.getByText(/accepting keeps it on the record/)).toBeInTheDocument()
  })

  it('offers an individually-scored class an opt-in flying-order split', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText('Every round flies Thermal duration.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Group size' })).toBeNull()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Fly in smaller groups' }))
    const size = screen.getByRole('textbox', { name: 'Group size' })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    expect(screen.getByRole('button', { name: 'Draw' })).toBeDisabled()
    await userEvent.type(size, '2')
    expect(screen.getByText('2 groups: 2 + 2 from 4 competitors.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByText('About these groups')).toBeInTheDocument()
    expect(screen.getByText(/flying order only/)).toBeInTheDocument()
    expect(screen.queryByText('SoarScore drew this with warnings')).toBeNull()
    expect(fake.calls.find((c) => c.path === '/draw-phase')?.body).toEqual({
      competitionId: { value: 'c-1' },
      rounds: 1,
      targetGroupSize: 2,
    })
  })

  it('suggests an even split when the size lands unevenly', async () => {
    renderApp({ respond: engine().respond, path: drawPath })

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Fly in smaller groups' }))
    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.type(screen.getByRole('textbox', { name: 'Group size' }), '3')

    expect(screen.getByText('1 group of 4 from 4 competitors.')).toBeInTheDocument()
    expect(screen.getByText('2 would give 2 groups: 2 + 2.')).toBeInTheDocument()
  })

  it('prefills a parameterised size from its binding', async () => {
    const paramPhase: FakeClassPhase = {
      tasks: [{ code: 'F5J', name: 'Thermal duration', group: { minPerGroup: { param: 'groupSize' } } }],
      rounds: { kind: 'FixedSequence', maxRounds: 20 },
    }
    renderApp({
      respond: engine({
        classPhase: paramPhase,
        parameters: [{ name: 'groupSize' }],
        parameterBindings: [{ parameterName: 'groupSize', boundValue: { kind: 'Number', number: 4 }, by: 'Pete' }],
      }).respond,
      path: drawPath,
    })
    expect(((await screen.findByRole('textbox', { name: 'Group size' })) as HTMLInputElement).value).toBe('4')
  })

  it('blocks the draw while a setup value is unbound, naming it', async () => {
    const paramPhase: FakeClassPhase = {
      tasks: [{ code: 'F5J', name: 'Thermal duration', group: { minPerGroup: { param: 'groupSize' } } }],
      rounds: { kind: 'FixedSequence', maxRounds: 20 },
    }
    const fake = engine({ classPhase: paramPhase, parameters: [{ name: 'groupSize' }] })
    renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText(/choose it under Class values first/)).toBeInTheDocument()
    const banner = await screen.findByRole('group', { name: 'Values still needed' })
    expect(banner).toHaveTextContent('Choose groupSize under Class values first')
    await userEvent.type(screen.getByRole('textbox', { name: 'Rounds' }), '1')
    const draw = screen.getByRole('button', { name: 'Draw' })
    expect(draw).toBeDisabled()
    await userEvent.click(draw)
    expect(fake.commands).not.toContain('POST /draw-phase')
  })
})

describe('previewing group shapes', () => {
  it('spreads the remainder one-per-group across the first groups', () => {
    expect(previewGroupSizes(9, 4)).toEqual([5, 4])
    expect(previewGroupSizes(11, 4)).toEqual([6, 5])
    expect(previewGroupSizes(12, 6)).toEqual([6, 6])
    expect(previewGroupSizes(4, 9)).toEqual([4])
    expect(describeGroupSizes([5, 4])).toBe('2 groups: 5 + 4')
    expect(describeGroupSizes([4])).toBe('1 group of 4')
  })

  it('suggests the nearest smaller size that lands no group bigger than asked', () => {
    expect(suggestEvenSize(11, 4, 2)).toBe(3)
    expect(suggestEvenSize(9, 4, 2)).toBe(3)
    expect(suggestEvenSize(11, 5, 2)).toBe(3)
    expect(suggestEvenSize(4, 3, 2)).toBe(2)
    expect(suggestEvenSize(12, 6, 2)).toBeNull()
    expect(suggestEvenSize(11, 5, 5)).toBeNull()
  })
})
