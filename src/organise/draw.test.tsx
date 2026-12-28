import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import {
  FakeEngine,
  TASK_CATALOGUE,
  type FakeClassPhase,
  type FakeCompetition,
  type FakePerson,
} from '../test/fakeEngine'
import {
  describeDummyGroupSizes,
  describeGroupSizes,
  groupByCode,
  localGroupFieldErrors,
  offendingGroupField,
  previewGroupSizes,
  shapingSize,
  suggestEvenSize,
} from './draw'
import { ApiError } from '../api/errors'
import type { GroupSizeInfo } from './draw'
import { at, must } from '../test/must'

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
    },
  ],
}

/** F3B: a fixed sequence flying three tasks per round, each with its own grouping. */
const F3B_PHASE: FakeClassPhase = {
  tasks: [
    { code: 'A', name: 'Duration', group: { minPerGroup: 2 } },
    { code: 'B', name: 'Distance', group: { minPerGroup: 2 } },
    { code: 'C', name: 'Speed', group: { minPerGroup: 4 } },
  ],
  rounds: { kind: 'FixedSequence', tasksPerRound: 3 },
}

const drawPath = '/competitions/c-1/organise/draw'

describe('previewing a draw with dummies', () => {
  it('says what the short group is made up with', () => {
    expect(describeDummyGroupSizes(11, 2)).toBe('5 groups of 2, then 1 group of 1 made up with 1 dummy')
    expect(describeDummyGroupSizes(10, 3)).toBe('3 groups of 3, then 1 group of 1 made up with 2 dummies')
    expect(describeDummyGroupSizes(8, 2)).toBe('4 groups of 2, so no dummy is needed')
    expect(describeDummyGroupSizes(1, 3)).toBe('1 group of 1 made up with 2 dummies')
  })
})

describe('grouping warnings', () => {
  it('puts one code together, in the order each code first appears', () => {
    const warning = (code: string, message: string) => ({ code, message })
    const first = warning('drawPhase.fieldTooSmall', 'Round 1')
    const other = warning('drawPhase.backToBackUnavoidable', 'Round 1 → Round 2')
    const second = warning('drawPhase.fieldTooSmall', 'Round 2')

    expect(groupByCode([first, other, second])).toEqual([[first, second], [other]])
    expect(groupByCode([])).toEqual([])
  })
})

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

  it('sends the dummy setting the organiser chose, and nothing when it is Off', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: drawPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    expect(screen.getByRole('combobox', { name: 'Dummies' })).toHaveValue('Off')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Dummies' }), 'Drawn')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    await screen.findByText('Waiting for your decision')
    expect(fake.calls.find((c) => c.path === '/draw-phase')?.body).toEqual({
      competitionId: { value: 'c-1' },
      rounds: 1,
      dummies: 'Drawn',
    })
  })

  it('previews the shape with dummies once they are asked for', async () => {
    renderApp({ respond: engine({ classPhase: SHALL_THREE }).respond, path: drawPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.clear(screen.getByRole('textbox', { name: 'Group size' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Group size' }), '3')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Dummies' }), 'Drawn')

    expect(
      screen.getByText(/1 group of 3, then 1 group of 1 made up with 2 dummies from 4 competitors/),
    ).toBeInTheDocument()
  })

  it('sends Open when the Contest Director will fill the dummies', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: drawPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Dummies' }), 'Open')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    await screen.findByText('Waiting for your decision')
    expect(fake.calls.find((c) => c.path === '/draw-phase')?.body).toMatchObject({ dummies: 'Open' })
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

  it('names the back-to-back policy shaping the draw, with a way to change it', async () => {
    const fake = engine()
    const { router } = renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText(/Back-to-back flights are prevented/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Change this under Details & settings' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/competitions/c-1/organise'))
  })

  it('says when back-to-back flights are allowed', async () => {
    renderApp({ respond: engine({ allowBackToBacks: true }).respond, path: drawPath })

    expect(await screen.findByText(/Back-to-back flights are allowed/)).toBeInTheDocument()
  })

  it('explains a class value that has to be chosen first', async () => {
    renderApp({ respond: engine({ parameterUnbound: true }).respond, path: drawPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "The class needs a value chosen before it can be drawn. Round 1 ('F5J'): parameter 'groupSize' has no value.",
    )
  })

  it('reads the engine refusal with the parameter label', async () => {
    renderApp({
      respond: engine({
        parameterUnbound: true,
        parameters: [
          {
            name: 'groupSize',
            label: 'Pilots per group',
            defaultValue: { kind: 'Number', number: 6 },
          },
        ],
      }).respond,
      path: drawPath,
    })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "The class needs a value chosen before it can be drawn. Round 1 ('F5J'): parameter 'Pilots per group' has no value.",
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

  it('draws a fixed-sequence phase that flies several tasks per round, with no task choices', async () => {
    const fake = engine({ classPhase: F3B_PHASE })
    renderApp({ respond: fake.respond, path: drawPath })

    // No task picker: every round flies the definition's tasks in order. Clear
    // each prefilled task size so every task-round groups from its own minimum.
    expect(await screen.findByText('Every round flies Duration, Distance, Speed.')).toBeInTheDocument()
    await userEvent.clear(screen.getByRole('textbox', { name: 'Group size — Duration' }))
    await userEvent.clear(screen.getByRole('textbox', { name: 'Group size — Distance' }))
    await userEvent.clear(screen.getByRole('textbox', { name: 'Group size — Speed' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Rounds' }), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByText('Waiting for your decision')).toBeInTheDocument()
    expect(fake.commands).toEqual(['POST /draw-phase'])
    expect(fake.calls.find((c) => c.path === '/draw-phase')?.body).toEqual({
      competitionId: { value: 'c-1' },
      rounds: 2,
    })
    // Each round reviews its task-rounds separately, in definition order.
    expect(await screen.findByRole('button', { name: 'Round 1 - Duration' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Round 1 - Distance' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Round 1 - Speed' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Round 2 - Speed' })).toBeInTheDocument()
    // The matrix counts each task-round's groups separately.
    expect(
      await screen.findByText(
        'Across every task, each pair of competitors meets between 2 and 4 times in the same group, 3.3 on average.',
      ),
    ).toBeInTheDocument()
    // Each task-round has its own grouping: task-round 2 pairs Tama's group differently.
    await userEvent.click(screen.getByRole('button', { name: 'Round 1 - Distance' }))
    let firstGroups: HTMLElement[] = []
    await waitFor(() => {
      firstGroups = screen.getAllByRole('list', { name: 'Round 1, group 1' })
      expect(firstGroups).toHaveLength(2)
    })
    expect(firstGroups).toHaveLength(2)
    expect(firstGroups[0]).toHaveTextContent('TamaAroha')
    expect(firstGroups[1]).toHaveTextContent('ArohaKiri')
  })

  it('sizes each task of a multi-task phase separately, broadcasting across rounds', async () => {
    const fake = engine({ classPhase: F3B_PHASE })
    renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText('Every round flies Duration, Distance, Speed.')).toBeInTheDocument()
    // One input per task, prefilled from that task's own minimum.
    const duration = screen.getByRole('textbox', { name: 'Group size — Duration' })
    const distance = screen.getByRole('textbox', { name: 'Group size — Distance' })
    const speed = screen.getByRole('textbox', { name: 'Group size — Speed' })
    expect((duration as HTMLInputElement).value).toBe('2')
    expect((distance as HTMLInputElement).value).toBe('2')
    expect((speed as HTMLInputElement).value).toBe('4')
    expect(screen.getByText(/Each task draws its own groups/)).toBeInTheDocument()
    // Prefilled shapes: Duration and Distance in pairs, Speed whole-field.
    expect(screen.getByText(/Duration: 2 groups: 2 \+ 2/)).toBeInTheDocument()
    expect(screen.getByText(/Speed: 1 group of 4/)).toBeInTheDocument()

    // Clearing back to the class minimum omits the arm; shaping Distance
    // alone sends one entry per task-round with nulls elsewhere.
    await userEvent.clear(duration)
    await userEvent.clear(speed)
    await userEvent.type(screen.getByRole('textbox', { name: 'Rounds' }), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByText('Waiting for your decision')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/draw-phase')?.body).toEqual({
      competitionId: { value: 'c-1' },
      rounds: 2,
      targetGroupSizes: [null, 2, null, null, 2, null],
    })
  })

  it('names the task-round a per-task size would breach, before the engine refuses it', async () => {
    renderApp({ respond: engine({ classPhase: F3B_PHASE }).respond, path: drawPath })

    const speed = await screen.findByRole('textbox', { name: 'Group size — Speed' })
    await userEvent.clear(speed)
    await userEvent.type(speed, '2')
    expect(
      screen.getByText(/Speed: 2 groups: 2 \+ 2.*below the Speed minimum \(4\); the engine will refuse it\./),
    ).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Group size — Speed:')
    expect(alert).toHaveTextContent('That size is below the class minimum.')
    // Only the offending task's input carries the red border and correction.
    expect(speed).toBeInvalid()
    expect(screen.getByText('Below the class minimum (4) — correct this size.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Group size — Duration' })).not.toBeInvalid()

    // Raising the size to the minimum reverts the input error and hides the
    // alert without needing a resubmit.
    await userEvent.clear(speed)
    await userEvent.type(speed, '4')
    expect(speed).not.toBeInvalid()
    expect(screen.queryByText('Below the class minimum (4) — correct this size.')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('marks a dip below the minimum before anything is sent', async () => {
    const fake = engine({ classPhase: F3B_PHASE })
    renderApp({ respond: fake.respond, path: drawPath })

    const speed = await screen.findByRole('textbox', { name: 'Group size — Speed' })
    await userEvent.clear(speed)
    await userEvent.type(speed, '2')

    // The control carries the red border and correction immediately, and the
    // alert names the field — with no command sent.
    expect(speed).toBeInvalid()
    expect(screen.getByText('Below the class minimum (4) — correct this size.')).toBeInTheDocument()
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Group size — Speed:')
    expect(alert).toHaveTextContent('Below the class minimum (4)')
    expect(screen.getByRole('textbox', { name: 'Group size — Duration' })).not.toBeInvalid()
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
  const withDummies: FakeCompetition['phase'] = {
    status: 'drawn',
    rounds: [{ taskRef: 'F5J', groups: [['k-tama', 'k-aroha', 'k-kiri'], ['k-mere']] }],
  }
  const drawnWith = (slots: NonNullable<FakeCompetition['dummySlots']>) =>
    engine({ phase: withDummies, dummySetting: 'Drawn', dummySlots: slots })

  it('shows a drawn dummy in its group, with who flies it', async () => {
    renderApp({ respond: drawnWith([{ label: 'Dummy A', flyer: { value: 'k-tama' } }]).respond, path: drawPath })
    expect(await screen.findByRole('list', { name: 'Round 1, group 2' })).toHaveTextContent(
      'MereDummy A, flown by Tama',
    )
    expect(screen.getByRole('list', { name: 'Round 1, group 1' })).not.toHaveTextContent('Dummy')
  })

  it('shows an open dummy as waiting for the Contest Director', async () => {
    renderApp({ respond: drawnWith([{ label: 'Dummy A' }]).respond, path: drawPath })
    expect(await screen.findByRole('list', { name: 'Round 1, group 2' })).toHaveTextContent(
      'MereDummy A, to be filled by the Contest Director on the day',
    )
  })

  it('shows how evenly pairs meet, from the draw matrix', async () => {
    renderApp({ respond: engine({ phase: drawn }).respond, path: drawPath })

    expect(
      await screen.findByText(
        'Each pair of competitors meets between 0 and 1 times in the same group, 0.7 on average.',
      ),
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

  it('shows the engine’s warning that fewer rounds were drawn than the class minimum', async () => {
    renderApp({
      respond: engine({
        phase: {
          ...drawn,
          warnings: [
            {
              code: 'drawPhase.roundsBelowClassMinimum',
              message: 'Phase 0: 3 round(s) drawn, but the class requires 4 for the contest to count.',
            },
          ],
        },
      }).respond,
      path: drawPath,
    })

    expect(await screen.findByText('SoarScore drew this with warnings')).toBeInTheDocument()
    expect(screen.getByText(/3 round\(s\) drawn, but the class requires 4/)).toBeInTheDocument()
  })

  it('shows unavoidable back-to-back boundaries as warnings', async () => {
    renderApp({
      respond: engine({
        phase: {
          ...drawn,
          warnings: [
            {
              code: 'drawPhase.backToBackUnavoidable',
              message:
                'Round 1 → Round 2: 2 pilot(s) fly the last group of the earlier task-round and the first group of the later one.',
            },
          ],
        },
      }).respond,
      path: drawPath,
    })

    expect(await screen.findByText('SoarScore drew this with warnings')).toBeInTheDocument()
    expect(screen.getByText(/Round 1 → Round 2/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Accept…' }))
    expect(screen.getByText(/accepting keeps it on the record/)).toBeInTheDocument()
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

  it('reviews every task-round of a multi-task round', async () => {
    const multiTaskDrawn: FakeCompetition['phase'] = {
      status: 'drawn',
      rounds: [
        {
          taskRef: 'A',
          groups: [
            ['k-tama', 'k-aroha'],
            ['k-kiri', 'k-mere'],
          ],
          taskRounds: [
            {
              taskRef: 'A',
              groups: [
                ['k-tama', 'k-aroha'],
                ['k-kiri', 'k-mere'],
              ],
            },
            {
              taskRef: 'B',
              groups: [
                ['k-aroha', 'k-kiri'],
                ['k-mere', 'k-tama'],
              ],
            },
            { taskRef: 'C', groups: [['k-tama', 'k-aroha', 'k-kiri', 'k-mere']] },
          ],
        },
      ],
    }
    renderApp({
      respond: engine({
        classPhase: F3B_PHASE,
        phase: multiTaskDrawn,
        protectionGroups: [{ id: { value: 'pg-1' }, name: 'Taupō MAC' }],
        violations: [
          { roundOrdinal: 1, taskRoundOrdinal: 1, groupOrdinal: 2, competitorA: 'k-kiri', competitorB: 'k-mere' },
          { roundOrdinal: 1, taskRoundOrdinal: 3, groupOrdinal: 1, competitorA: 'k-kiri', competitorB: 'k-mere' },
          { roundOrdinal: 1, taskRoundOrdinal: 2, groupOrdinal: 1, competitorA: 'k-aroha', competitorB: 'k-kiri' },
          // Another phase's violation can't be placed in this phase's task-rounds.
          {
            phaseOrdinal: 1,
            roundOrdinal: 1,
            taskRoundOrdinal: 2,
            groupOrdinal: 1,
            competitorA: 'k-tama',
            competitorB: 'k-mere',
          },
        ],
      }).respond,
      path: drawPath,
    })

    expect(await screen.findByRole('button', { name: 'Round 1 - Duration' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Round 1 - Distance' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Round 1 - Speed' })).toBeInTheDocument()
    // The matrix counts a co-location once per task-round.
    expect(
      await screen.findByText(
        'Across every task, each pair of competitors meets between 1 and 2 times in the same group, 1.7 on average.',
      ),
    ).toBeInTheDocument()
    // The same pair in two task-rounds reads as two lines, each named as its Groups heading.
    expect(await screen.findByText('Round 1 - Duration, group 2: Kiri and Mere')).toBeInTheDocument()
    expect(screen.getByText('Round 1 - Speed, group 1: Kiri and Mere')).toBeInTheDocument()
    expect(screen.getByText('Round 1 - Distance, group 1: Aroha and Kiri')).toBeInTheDocument()
    expect(screen.getByText('Round 1, group 1: Tama and Mere')).toBeInTheDocument()
    expect(screen.queryByText('Round 1, group 2: Kiri and Mere')).not.toBeInTheDocument()
  })

  it('shows one fairness matrix per task on a multi-task draw', async () => {
    const multiTaskDrawn: FakeCompetition['phase'] = {
      status: 'drawn',
      rounds: [
        {
          taskRef: 'A',
          groups: [
            ['k-tama', 'k-aroha'],
            ['k-kiri', 'k-mere'],
          ],
          taskRounds: [
            {
              taskRef: 'A',
              groups: [
                ['k-tama', 'k-aroha'],
                ['k-kiri', 'k-mere'],
              ],
            },
            {
              taskRef: 'B',
              groups: [
                ['k-aroha', 'k-kiri'],
                ['k-mere', 'k-tama'],
              ],
            },
            { taskRef: 'C', groups: [['k-tama', 'k-aroha', 'k-kiri', 'k-mere']] },
          ],
        },
      ],
    }
    renderApp({
      respond: engine({ classPhase: F3B_PHASE, phase: multiTaskDrawn }).respond,
      path: drawPath,
    })

    // The aggregate now names its coverage, and every grid carries it too.
    expect(
      await screen.findByText(
        'Across every task, each pair of competitors meets between 1 and 2 times in the same group, 1.7 on average.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 4, name: 'All tasks combined' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'All tasks meetings per pair' })).toBeInTheDocument()
    // Plus one grid per task, each with its own sentence.
    expect(screen.getByRole('heading', { level: 4, name: 'Distance only' })).toBeInTheDocument()
    expect(screen.getByText(/In Duration, each pair meets between 0 and 1 times/)).toBeInTheDocument()
    expect(screen.getByText(/In Speed, each pair meets once/)).toBeInTheDocument()
    const distance = screen.getByRole('table', { name: 'Distance meetings per pair' })
    expect(within(distance).getByTitle('Aroha and Kiri meet once')).toHaveTextContent('1')
    expect(within(distance).getByTitle('Tama and Mere meet once')).toHaveTextContent('1')
    expect(within(distance).getByTitle('Tama and Kiri meet 0 times')).toHaveTextContent('0')
    const speed = screen.getByRole('table', { name: 'Speed meetings per pair' })
    expect(within(speed).getByTitle('Tama and Mere meet once')).toHaveTextContent('1')
  })
})

describe('deciding', () => {
  it('accepts only after confirming, which closes entries on the field page', async () => {
    const fake = engine({ phase: drawn })
    const { router } = renderApp({ respond: fake.respond, path: drawPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Accept…' }))
    expect(fake.commands).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Yes, accept' }))

    expect(await screen.findByText('Accepted')).toBeInTheDocument()
    expect(fake.commands).toEqual(['POST /accept-draw'])

    await router.navigate({ to: '/competitions/$competitionId/organise/field', params: { competitionId: 'c-1' } })
    expect(await screen.findByText('Entries are closed')).toBeInTheDocument()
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
      respond: engine({ phase: { ...drawn, status: 'accepted' }, entriesExist: true }).respond,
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

describe('the draw page access', () => {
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

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Group size:')
    expect(alert).toHaveTextContent('That size is below the class minimum.')
    // The offending input carries the red border and correction.
    expect(size).toBeInvalid()
    expect(screen.getByText('Below the class minimum (3) — correct this size.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Rounds' })).toBeInTheDocument()

    // Raising the size to the minimum reverts the input error and hides the
    // alert without needing a resubmit.
    await userEvent.clear(size)
    await userEvent.type(size, '3')
    expect(size).not.toBeInvalid()
    expect(screen.queryByText('Below the class minimum (3) — correct this size.')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('marks a single size dipped below the minimum before anything is sent', async () => {
    const fake = engine({ classPhase: SHALL_THREE })
    renderApp({ respond: fake.respond, path: drawPath })

    const size = await screen.findByRole('textbox', { name: 'Group size' })
    await userEvent.clear(size)
    await userEvent.type(size, '2')

    expect(size).toBeInvalid()
    expect(screen.getByText('Below the class minimum (3) — correct this size.')).toBeInTheDocument()
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Group size:')
    expect(alert).toHaveTextContent('Below the class minimum (3)')
    expect(fake.commands).toEqual([])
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
    // The accept step names the breach again, not just a count.
    expect(screen.getAllByText(/smaller than the class's SHOULD-level minimum/)).toHaveLength(2)
  })

  it('shows warnings of one kind together, the rest behind a button, here and in the accept step', async () => {
    renderApp({ respond: engine({ classPhase: SHOULD_THREE }).respond, path: drawPath })

    const size = await screen.findByRole('textbox', { name: 'Group size' })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Rounds' }), '3')
    await userEvent.clear(size)
    await userEvent.type(size, '2')
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    const alert = await screen.findByRole('group', { name: 'SoarScore drew this with warnings' })
    expect(within(alert).getByText(/^Round 1:/)).toBeVisible()
    expect(within(alert).queryByText(/^Round 2:/)).toBeNull()

    const more = within(alert).getByRole('button', { name: 'Show 2 more like this' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(more).toHaveAccessibleDescription(/^Round 1:/)
    await userEvent.click(more)

    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(more).toHaveAccessibleName('Show fewer')
    await waitFor(() => expect(within(alert).getByText(/^Round 2:/)).toBeVisible())
    expect(within(alert).getByText(/^Round 3:/)).toBeVisible()

    await userEvent.click(screen.getByRole('button', { name: 'Accept…' }))
    const confirm = screen.getByRole('group', { name: 'Accept this draw?' })
    expect(within(confirm).getByText(/This draw carries 3 warnings/)).toBeInTheDocument()
    await userEvent.click(within(confirm).getByRole('button', { name: 'Show 2 more like this' }))
    await waitFor(() => expect(within(confirm).getByText(/^Round 3:/)).toBeVisible())
  })

  it('previews and draws the class minimum when a size bigger than the field meets a SHOULD minimum', async () => {
    // The engine keeps the advisory minimum as the shaping size and warns
    // fieldTooSmall; it does not draw the whole field (review, 2026-10-23).
    const SHOULD_TWO: FakeClassPhase = {
      tasks: [{ code: 'F3J', name: 'Thermal duration', group: { minPerGroup: 2, minEnforcement: 'Should' } }],
      rounds: { kind: 'FixedSequence', maxRounds: 20 },
    }
    const fake = engine({ classPhase: SHOULD_TWO })
    renderApp({ respond: fake.respond, path: drawPath })

    const size = await screen.findByRole('textbox', { name: 'Group size' })
    await userEvent.type(screen.getByRole('textbox', { name: 'Rounds' }), '1')
    await userEvent.clear(size)
    await userEvent.type(size, '9')
    expect(
      screen.getByText(
        '9 is bigger than the field, so the draw keeps the class minimum (2) and records a warning: 2 groups: 2 + 2 from 4 competitors.',
      ),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Draw' }))

    expect(await screen.findByText('SoarScore drew this with warnings')).toBeInTheDocument()
    expect(at(must(fake.firstCompetition.phase).rounds, 0).groups).toHaveLength(2)
  })

  it('says the field is short of an advisory minimum when the size is the minimum itself', async () => {
    const SHOULD_SIX: FakeClassPhase = {
      tasks: [{ code: 'F5J', name: 'Duration', group: { minPerGroup: 6, minEnforcement: 'Should' } }],
      rounds: { kind: 'FixedSequence', maxRounds: 20 },
    }
    renderApp({ respond: engine({ classPhase: SHOULD_SIX }).respond, path: drawPath })

    expect(
      await screen.findByText(
        'The field is smaller than the advisory minimum (6), so the draw records a warning: 1 group of 4 from 4 competitors.',
      ),
    ).toBeInTheDocument()
  })

  it('says when the even-split suggestion is below an advisory minimum', async () => {
    const fake = engine({ classPhase: SHOULD_THREE })
    renderApp({ respond: fake.respond, path: drawPath })

    const size = await screen.findByRole('textbox', { name: 'Group size' })
    await userEvent.clear(size)
    await userEvent.type(size, '3')
    // 4 at size 3 draws one group of 4; 2 lands no group bigger than asked.
    expect(
      screen.getByText(
        '2 would give 2 groups: 2 + 2, below the advisory minimum (3), so it draws with a recorded warning.',
      ),
    ).toBeInTheDocument()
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

    // An operational note is information, not a warning kept on the record.
    await userEvent.click(screen.getByRole('button', { name: 'Accept…' }))
    expect(screen.getByRole('group', { name: 'Accept this draw?' })).toBeInTheDocument()
    expect(screen.queryByText(/accepting keeps/)).toBeNull()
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
    expect((await screen.findByRole<HTMLInputElement>('textbox', { name: 'Group size' })).value).toBe('4')
  })

  it('blocks the draw while a setup value is unbound, naming it by label', async () => {
    const paramPhase: FakeClassPhase = {
      tasks: [{ code: 'F5J', name: 'Thermal duration', group: { minPerGroup: { param: 'groupSize' } } }],
      rounds: { kind: 'FixedSequence', maxRounds: 20 },
    }
    const fake = engine({
      classPhase: paramPhase,
      parameters: [{ name: 'groupSize', label: 'Pilots per group' }],
    })
    renderApp({ respond: fake.respond, path: drawPath })

    expect(await screen.findByText(/choose it under Class values first/)).toBeInTheDocument()
    const banner = await screen.findByRole('group', { name: 'Values still needed' })
    expect(banner).toHaveTextContent('Choose Pilots per group under Class values first')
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

  it('keeps an advisory class minimum when the request is bigger than the field', () => {
    expect(shapingSize(20, 12, 4, 'Should')).toEqual({ size: 4, keepsClassMinimum: true })
    expect(shapingSize(20, 12, 4, 'Shall')).toEqual({ size: 20, keepsClassMinimum: false })
    expect(shapingSize(6, 12, 4, 'Should')).toEqual({ size: 6, keepsClassMinimum: false })
    expect(shapingSize(3, 2, 4, 'Should')).toEqual({ size: 3, keepsClassMinimum: false })
    expect(shapingSize(20, 12, null, 'Should')).toEqual({ size: 20, keepsClassMinimum: false })
  })
})

describe('offendingGroupField', () => {
  const single: GroupSizeInfo = {
    eligible: 4,
    minimum: 3,
    enforcement: 'Shall',
    individualScoring: false,
    paramName: null,
    prefill: 3,
    perTask: [{ code: 'F3K', name: 'Hand launch', minimum: 3, enforcement: 'Shall', paramName: null }],
  }
  const multi: GroupSizeInfo = {
    eligible: 4,
    minimum: 4,
    enforcement: 'Shall',
    individualScoring: false,
    paramName: null,
    prefill: 4,
    perTask: [
      { code: 'A', name: 'Duration', minimum: 2, enforcement: 'Shall', paramName: null },
      { code: 'B', name: 'Distance', minimum: 2, enforcement: 'Shall', paramName: null },
      { code: 'C', name: 'Speed', minimum: 4, enforcement: 'Shall', paramName: null },
    ],
  }

  it('names the single Group size input for a single-task refusal', () => {
    const error = new ApiError(
      400,
      'drawPhase.groupBelowClassMinimum',
      "Round 1: the requested group size (2) is smaller than the class's minimum group size (3).",
    )
    expect(offendingGroupField(error, single, false)).toEqual({
      label: 'Group size',
      taskCode: undefined,
      inputError: 'Below the class minimum (3) — correct this size.',
    })
  })

  it('names the offending task input from the engine detail on a multi-task refusal', () => {
    const error = new ApiError(
      400,
      'drawPhase.groupBelowClassMinimum',
      "Round 1, task-round 3 ('C'): the requested group size (2) is smaller than the class's minimum group size (4).",
    )
    expect(offendingGroupField(error, multi, true)).toEqual({
      label: 'Group size — Speed',
      taskCode: 'C',
      inputError: 'Below the class minimum (4) — correct this size.',
    })
  })

  it('names the offending task for a too-small field or an entry below 2', () => {
    const tooSmall = new ApiError(
      400,
      'drawPhase.fieldTooSmall',
      "Round 1, task-round 1 ('A'): the eligible field (4) is smaller than the requested group size (9).",
    )
    expect(offendingGroupField(tooSmall, multi, true)?.label).toBe('Group size — Duration')
    expect(offendingGroupField(tooSmall, multi, true)?.inputError).toMatch(/entered field/)
    const entry = new ApiError(
      400,
      'drawPhase.targetGroupSizesEntryInvalid',
      "Round 1, task-round 2 ('B'): target group size must be at least 2.",
    )
    expect(offendingGroupField(entry, multi, true)).toEqual({
      label: 'Group size — Distance',
      taskCode: 'B',
      inputError: 'Must be at least 2 — correct this size.',
    })
  })

  it('leaves unrelated refusals generic with no marked input', () => {
    const other = new ApiError(
      400,
      'drawPhase.parameterUnbound',
      "Round 1 ('F5J'): parameter 'groupSize' has no value.",
    )
    expect(offendingGroupField(other, single, false)).toBeUndefined()
    expect(offendingGroupField(other, multi, true)).toBeUndefined()
  })

  it('clears the field error once the typed size would pass', () => {
    const error = new ApiError(
      400,
      'drawPhase.groupBelowClassMinimum',
      "Round 1: the requested group size (2) is smaller than the class's minimum group size (3).",
    )
    // Still below the minimum: the error stays.
    expect(offendingGroupField(error, single, false, { singleValue: 2 })).toBeDefined()
    // Raised to the minimum, or cleared back to it: the error reverts.
    expect(offendingGroupField(error, single, false, { singleValue: 3 })).toBeUndefined()
    expect(offendingGroupField(error, single, false, { singleValue: '' })).toBeUndefined()
  })

  it('clears only the fixed per-task input', () => {
    const error = new ApiError(
      400,
      'drawPhase.groupBelowClassMinimum',
      "Round 1, task-round 3 ('C'): the requested group size (2) is smaller than the class's minimum group size (4).",
    )
    expect(offendingGroupField(error, multi, true, { taskValues: [2, 2, 2] })).toBeDefined()
    expect(offendingGroupField(error, multi, true, { taskValues: [2, 2, 4] })).toBeUndefined()
    expect(offendingGroupField(error, multi, true, { taskValues: [2, 2, undefined] })).toBeUndefined()
  })
})

describe('localGroupFieldErrors', () => {
  const single: GroupSizeInfo = {
    eligible: 4,
    minimum: 3,
    enforcement: 'Shall',
    individualScoring: false,
    paramName: null,
    prefill: 3,
    perTask: [{ code: 'F3K', name: 'Hand launch', minimum: 3, enforcement: 'Shall', paramName: null }],
  }
  const multi: GroupSizeInfo = {
    eligible: 4,
    minimum: 4,
    enforcement: 'Shall',
    individualScoring: false,
    paramName: null,
    prefill: 4,
    perTask: [
      { code: 'A', name: 'Duration', minimum: 2, enforcement: 'Shall', paramName: null },
      { code: 'B', name: 'Distance', minimum: 2, enforcement: 'Shall', paramName: null },
      { code: 'C', name: 'Speed', minimum: 4, enforcement: 'Shall', paramName: null },
    ],
  }

  it('flags a single size below the minimum, and nothing when valid or blank', () => {
    expect(localGroupFieldErrors(single, false, 2, [])).toEqual([
      { label: 'Group size', taskCode: undefined, inputError: 'Below the class minimum (3) — correct this size.' },
    ])
    expect(localGroupFieldErrors(single, false, 3, [])).toEqual([])
    expect(localGroupFieldErrors(single, false, '', [])).toEqual([])
  })

  it('flags each task below its own minimum, skipping blanks', () => {
    expect(localGroupFieldErrors(multi, true, '', [2, 1, 2]).map((e) => e.taskCode)).toEqual(['B', 'C'])
    expect(localGroupFieldErrors(multi, true, '', [2, undefined, 4])).toEqual([])
  })

  it('leaves an advisory SHOULD minimum alone', () => {
    const advisory: GroupSizeInfo = { ...single, enforcement: 'Should' }
    expect(localGroupFieldErrors(advisory, false, 2, [])).toEqual([])
  })
})
