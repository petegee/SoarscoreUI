import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { at } from '../test/must'
import {
  DURATION_METRICS,
  FakeEngine,
  type FakeClassPhase,
  type FakeCompetition,
  type FakeEntry,
  type FakePerson,
  type FakePhase,
} from '../test/fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
const wiremu: FakePerson = { id: 'p-wiremu', name: 'Wiremu', email: 'wiremu@example.org', roles: [] }

const field = () =>
  [tama, aroha].map((person, i) => ({
    id: `k-${person.name.toLowerCase()}`,
    personId: person.id,
    number: i + 1,
    withdrawnAt: null as string | null,
  }))

/** Two rounds: round 1 Tama unrecorded, round 2 Tama recorded. */
const accepted = (): FakePhase => ({
  status: 'accepted',
  rounds: [
    {
      taskRef: 'F5J',
      groups: [['k-tama', 'k-aroha']],
      taskRounds: [
        {
          taskRef: 'F5J',
          groups: [['k-tama', 'k-aroha']],
          spots: {
            'g-1-1': [
              { competitorId: 'k-tama', spot: 1 },
              { competitorId: 'k-aroha', spot: 2 },
            ],
          },
        },
      ],
    },
    {
      taskRef: 'F5J',
      groups: [['k-aroha', 'k-tama']],
      taskRounds: [
        {
          taskRef: 'F5J',
          groups: [['k-aroha', 'k-tama']],
          spots: {
            'g-2-1': [
              { competitorId: 'k-aroha', spot: 1 },
              { competitorId: 'k-tama', spot: 2 },
            ],
          },
        },
      ],
    },
  ],
})

/** A class whose landing is scored after normalising, as ALES 200 is. */
function alesClass(rows: { upTo: number; points: number }[]): FakeClassPhase {
  return {
    tasks: [
      {
        code: 'F5J',
        name: 'Thermal duration',
        metrics: DURATION_METRICS,
        normalised: [{ metric: 'landingDistance', rows }],
      },
    ],
    rounds: { kind: 'FixedSequence', maxRounds: 20 },
  }
}

/** The ALES 200 landing bands these tests use: 1 m is worth 50. */
const ALES_LANDING_TABLE = [
  { upTo: 0, points: 0 },
  { upTo: 1, points: 50 },
  { upTo: 2, points: 45 },
]

/** Tama's round 2 entry: a flight time, and a landing at `metres`. */
function entryWithLanding(metres: number): FakeEntry[] {
  return [
    {
      id: 'e-tama-r2',
      round: 2,
      groupId: 'g-2-1',
      competitorId: 'k-tama',
      role: 'Original',
      flights: [
        {
          sequence: 1,
          measurements: {
            flightTime: { kind: 'Number', number: 605 },
            landingDistance: { kind: 'Number', number: metres },
          },
        },
      ],
    },
  ]
}

/**
 * A table row's figures, in the table's column order
 * (entry-card-results-table.md WI-3). The metric is the row's header, so these
 * are the cells after it.
 */
function figuresOf(row: HTMLElement): { recorded: HTMLElement; raw: HTMLElement; normalised: HTMLElement } {
  const cells = within(row).getAllByRole('cell')
  return { recorded: at(cells, 0), raw: at(cells, 1), normalised: at(cells, 2) }
}

function engine(competition: Partial<FakeCompetition> = {}, me: FakePerson = tama) {
  return new FakeEngine(me, {
    people: [pete, tama, aroha, wiremu].filter((p) => p.id !== me.id),
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        capturePolicy: { mode: 'CompetitorsOnly', capturers: [] },
        competitors: field(),
        phase: accepted(),
        entries: [
          {
            id: 'e-tama-r2',
            round: 2,
            groupId: 'g-2-1',
            competitorId: 'k-tama',
            role: 'Original',
            flights: [
              {
                sequence: 1,
                measurements: {
                  flightTime: { kind: 'Number', number: 400 },
                  landingDistance: { kind: 'Number', number: 5 },
                },
              },
            ],
          },
        ],
        ...competition,
      },
    ],
  })
}

const own = '/competitions/c-1/enter'
const ownRound1 = '/competitions/c-1/enter/0/1/1'

describe("the competitor's own entries (competitor-shell.md WI-6)", () => {
  it('lists the unrecorded entries first, each with round, group, spot and its link', async () => {
    renderApp({ respond: engine().respond, path: own })

    const pending = await screen.findByRole('navigation', { name: 'Not recorded yet' })
    const row1 = within(pending).getByRole('link', { name: /Round 1/ })
    expect(row1).toHaveAttribute('href', ownRound1)
    expect(row1).toHaveTextContent('Group 1')
    expect(row1).toHaveTextContent('Spot 1')
    // The task summary is not repeated on the list row (WI-1).
    expect(row1).not.toHaveTextContent('Working time')
    expect(row1).toHaveTextContent('Not recorded')

    const recorded = screen.getByRole('navigation', { name: 'Recorded' })
    expect(within(recorded).getByRole('link', { name: /Round 2/ })).toHaveAttribute(
      'href',
      '/competitions/c-1/enter/0/2/1',
    )
    // The unrecorded list comes before the recorded one.
    expect(pending.compareDocumentPosition(recorded) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('offers the round → pilot path as a secondary link where the policy allows scoring others', async () => {
    renderApp({ respond: engine().respond, path: own })

    expect(await screen.findByRole('link', { name: "Enter another pilot's scores" })).toHaveAttribute(
      'href',
      '/competitions/c-1/score',
    )
  })

  it('hides the secondary link under OwnEntryOnly', async () => {
    renderApp({
      respond: engine({ capturePolicy: { mode: 'OwnEntryOnly', capturers: [] } }).respond,
      path: own,
    })

    expect(await screen.findByRole('heading', { name: 'Your entries' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: "Enter another pilot's scores" })).not.toBeInTheDocument()
  })

  it("does not call an entry 'not recorded' when its recording read fails (R5)", async () => {
    renderApp({ respond: engine({ recordingDefect: true }).respond, path: own })

    expect(await screen.findByText("Couldn't load your entries")).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Not recorded yet' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Recorded' })).not.toBeInTheDocument()
    // Scoring others doesn't depend on their own reads.
    expect(screen.getByRole('link', { name: "Enter another pilot's scores" })).toBeInTheDocument()
  })

  it('refuses someone outside the field, naming the gate', async () => {
    renderApp({ respond: engine({}, wiremu).respond, path: own })

    expect(await screen.findByText('Your own entries are for competitors')).toBeInTheDocument()
    expect(screen.getByText(/Only a live competitor the capture policy admits/)).toBeInTheDocument()
  })
})

describe('the own-entry form (competitor-shell.md WI-7)', () => {
  it('shows round, group and spot, and confirms a save as a plain notification', async () => {
    renderApp({ respond: engine().respond, path: ownRound1 })

    expect(await screen.findByRole('heading', { name: 'Tama' })).toBeInTheDocument()
    expect(screen.getByText(/Round 1 - Thermal duration/)).toBeInTheDocument()
    // No task summary anywhere (competitor-entries-list-summary.md).
    expect(screen.queryByText(/Working time/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Your entries' })).toHaveAttribute('href', own)

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '3')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const saved = await screen.findByRole('status', { name: 'Saved' })
    expect(within(saved).getByText('SoarScore has it. Its result is below.')).toBeInTheDocument()
    // A plain notification: no actions of its own. Returning to the list is the
    // header's "← Your entries"; stepping on is the round nav's "Next round".
    expect(within(saved).queryByRole('link')).not.toBeInTheDocument()
    expect(within(saved).queryByRole('button')).not.toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Results' })).toBeInTheDocument()
  })

  it('keeps a plain notification even when a later entry is unrecorded', async () => {
    renderApp({ respond: engine({ entries: [] }).respond, path: ownRound1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '3')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    const saved = await screen.findByRole('status', { name: 'Saved' })
    expect(within(saved).queryByRole('link', { name: 'Next entry' })).not.toBeInTheDocument()
    // The engine's result still confirms the save (job C1).
    expect(await screen.findByRole('region', { name: 'Results' })).toBeInTheDocument()
  })

  it('starts a fresh form with no saved state when stepping to another round', async () => {
    const { router } = renderApp({ respond: engine().respond, path: ownRound1 })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (min)' }), '8')
    await userEvent.type(flight.getByRole('textbox', { name: 'Flight time (sec)' }), '32')
    await userEvent.type(flight.getByRole('textbox', { name: 'Landing distance (m)' }), '3')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByRole('status', { name: 'Saved' })

    const nav = within(screen.getByRole('navigation', { name: 'Your rounds' }))
    await userEvent.click(nav.getByRole('link', { name: /Next round/ }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/competitions/c-1/enter/0/2/1'))
    // The next round's own form, without the previous entry's saved state.
    expect((await screen.findAllByText(/Round 2 - /)).length).toBeGreaterThan(0)
    expect(screen.queryByRole('status', { name: 'Saved' })).not.toBeInTheDocument()
  })

  it('shows the recorded value and the engine’s points in one card (entry-screens-tidy.md WI-2)', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/enter/0/2/1' })

    const result = await screen.findByRole('region', { name: 'Results' })
    const table = within(result).getByRole('table', { name: /values and points/ })
    for (const head of ['Metric', 'Recorded', 'Raw', 'Normalised']) {
      expect(within(table).getByRole('columnheader', { name: head })).toBeInTheDocument()
    }
    // The recorded flight time as a stopwatch reads it, with the engine's raw
    // points beside it (entry-card-results-table.md WI-2, WI-3).
    const flightTimeRow = within(table).getByRole('row', { name: /Flight time/ })
    expect(within(flightTimeRow).getByRole('rowheader', { name: 'Flight time' })).toBeInTheDocument()
    const flightTime = figuresOf(flightTimeRow)
    expect(within(flightTime.recorded).getByText('6:40')).toBeInTheDocument()
    expect(flightTime.raw).toHaveTextContent('400')
    expect(flightTime.normalised).toHaveTextContent('—')
    // Correction is not per row: the card is read-only.
    expect(within(table).queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows a value’s points from after normalising in its own column (entry-card-normalised-points.md WI-1)', async () => {
    renderApp({
      respond: engine({ classPhase: alesClass(ALES_LANDING_TABLE), entries: entryWithLanding(1) }).respond,
      path: '/competitions/c-1/enter/0/2/1',
    })

    const result = await screen.findByRole('region', { name: 'Results' })
    const table = within(result).getByRole('table', { name: /values and points/ })
    // The engine's award for a 1 m landing, added after normalising, sits in the
    // landing's own row's Normalised column, and Raw says it awarded none.
    const landing = figuresOf(within(table).getByRole('row', { name: /Landing distance/ }))
    expect(within(landing.recorded).getByText('1')).toBeInTheDocument()
    expect(landing.raw).toHaveTextContent('—')
    expect(landing.normalised).toHaveTextContent('50')
    // A pre-normalisation award is in Raw, and Normalised says none.
    const flightTime = figuresOf(within(table).getByRole('row', { name: /Flight time/ }))
    expect(within(flightTime.recorded).getByText('10:05')).toBeInTheDocument()
    expect(flightTime.raw).toHaveTextContent('605')
    expect(flightTime.normalised).toHaveTextContent('—')
  })

  it('shows a normalised award of zero as the engine’s own zero, not a blank cell', async () => {
    renderApp({
      respond: engine({
        classPhase: alesClass([{ upTo: 0, points: 0 }]),
        entries: entryWithLanding(1),
      }).respond,
      path: '/competitions/c-1/enter/0/2/1',
    })

    const result = await screen.findByRole('region', { name: 'Results' })
    const table = within(result).getByRole('table', { name: /values and points/ })
    expect(figuresOf(within(table).getByRole('row', { name: /Landing distance/ })).normalised).toHaveTextContent('0')
  })

  it('shows nothing after normalising when the class scores nothing there', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/enter/0/2/1' })

    const result = await screen.findByRole('region', { name: 'Results' })
    const table = within(result).getByRole('table', { name: /values and points/ })
    for (const row of within(table).getAllByRole('row').slice(1)) {
      expect(figuresOf(row).normalised).toHaveTextContent('—')
    }
  })

  it('shows a recorded entry and offers a correction', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/enter/0/2/1' })

    expect(await screen.findByRole('heading', { name: 'Tama' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Correct a recorded value…' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Results' })).toBeInTheDocument()
  })

  it('steps between the pilot’s own rounds in draw order (entry-round-nav.md)', async () => {
    renderApp({ respond: engine().respond, path: ownRound1 })

    // Round 1 is the first of Tama's own task-rounds, so only "next" leads on.
    const first = within(await screen.findByRole('navigation', { name: 'Your rounds' }))
    expect(first.getByRole('button', { name: /Previous round/ })).toBeDisabled()
    expect(first.getByRole('link', { name: /Next round/ })).toHaveAttribute('href', '/competitions/c-1/enter/0/2/1')
  })

  it('steps back to the previous own round from the last one', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/enter/0/2/1' })

    const last = within(await screen.findByRole('navigation', { name: 'Your rounds' }))
    expect(last.getByRole('link', { name: /Previous round/ })).toHaveAttribute('href', '/competitions/c-1/enter/0/1/1')
    expect(last.getByRole('button', { name: /Next round/ })).toBeDisabled()
  })
})

describe("an organiser who also competes: the 'Enter my scores' link", () => {
  const petePhase = (): FakePhase => ({
    status: 'accepted',
    rounds: [
      {
        taskRef: 'F5J',
        groups: [['k-pete', 'k-aroha']],
        taskRounds: [
          {
            taskRef: 'F5J',
            groups: [['k-pete', 'k-aroha']],
            spots: {
              'g-1-1': [
                { competitorId: 'k-pete', spot: 1 },
                { competitorId: 'k-aroha', spot: 2 },
              ],
            },
          },
        ],
      },
    ],
  })
  const petesField = () => [
    { id: 'k-pete', personId: pete.id, number: 1, withdrawnAt: null as string | null },
    { id: 'k-aroha', personId: aroha.id, number: 2, withdrawnAt: null as string | null },
  ]
  const recorded: FakeEntry = {
    id: 'e-pete-r1',
    round: 1,
    groupId: 'g-1-1',
    competitorId: 'k-pete',
    role: 'Original',
    flights: [
      {
        sequence: 1,
        measurements: {
          flightTime: { kind: 'Number', number: 400 },
          landingDistance: { kind: 'Number', number: 5 },
        },
      },
    ],
  }

  it('is offered while an own entry is still unrecorded', async () => {
    const fake = engine({ competitors: petesField(), phase: petePhase(), entries: [] }, pete)
    renderApp({ respond: fake.respond, path: '/competitions/c-1/organise/day' })

    const areas = await screen.findByRole('navigation', { name: 'Competition areas' })
    expect(within(areas).getByRole('link', { name: 'Enter my scores' })).toBeInTheDocument()
  })

  it('goes once every own entry is recorded', async () => {
    const fake = engine({ competitors: petesField(), phase: petePhase(), entries: [recorded] }, pete)
    renderApp({ respond: fake.respond, path: '/competitions/c-1/organise/day' })

    // The link shows until the recordings say every own entry is in, then goes.
    await screen.findByRole('link', { name: 'Enter my scores' })
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Competition areas' })).not.toBeInTheDocument())
  })
})

// jsdom lays nothing out, so these check which parts are marked as dropped
// below `sm`; the positions were measured in a browser.
describe('the header above an entry (score-form-save-reach.md WI-1)', () => {
  const classLine = async () => (await screen.findByRole('heading', { level: 1, name: 'Club day' })).nextElementSibling

  it('is the name alone on a phone on the own-entry page', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/enter/0/1/1' })
    await screen.findByRole('button', { name: 'Save' })
    expect(await classLine()).toHaveClass('mantine-visible-from-sm')
  })

  it('leaves an organiser’s Enter my scores to the bottom bar on a phone (WI-1)', async () => {
    const fake = engine({}, { ...tama, roles: ['Organiser'] })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/enter/0/1/1' })
    const areas = await screen.findByRole('navigation', { name: 'Competition areas' })
    expect(areas).toHaveClass('mantine-visible-from-sm')
  })

  it.each([
    ['is left to the bottom bar above Your entries', '/competitions/c-1/enter', true],
    ['stays on a phone on the organiser’s other pages', '/competitions/c-1/results', false],
  ])('an organiser’s Enter my scores %s (organiser-pilot-phone-route.md WI-2)', async (_, path, dropped) => {
    const fake = engine({}, { ...tama, roles: ['Organiser'] })
    renderApp({ respond: fake.respond, path })
    const areas = await screen.findByRole('navigation', { name: 'Competition areas' })
    expect(areas.classList.contains('mantine-visible-from-sm')).toBe(dropped)
  })

  it('keeps the class, location and dates on a phone elsewhere', async () => {
    renderApp({ respond: engine().respond, path: '/competitions/c-1/enter' })
    expect(await classLine()).not.toHaveClass('mantine-visible-from-sm')
  })
})
