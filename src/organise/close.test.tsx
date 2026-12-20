// The Close section (director-shell-run-the-day.md WI-9): the final standings,
// read-only, the pending ties and Finalise, driven over the fake engine. The
// same controls left Results (WI-11), whose tests no longer cover them.

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { renderApp, type Respond } from '../test/app'
import { DURATION_METRICS, FakeEngine, type FakeCompetition, type FakePerson, type FakePhase } from '../test/fakeEngine'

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
  rounds: [{ taskRef: 'F5J', groups: [['k-tama', 'k-aroha']] }],
})

const standings: FakeCompetition['standings'] = [
  { competitorId: 'k-kiri', score: 1979.1873141724479, placing: 1 },
  { competitorId: 'k-tama', score: 1000, placing: 2 },
  { competitorId: 'k-aroha', score: 1000, placing: 3 },
]

function engine(competition: Partial<FakeCompetition> = {}, me: FakePerson = pete) {
  return new FakeEngine(me, {
    people: [pete, tama, aroha, kiri, mere].filter((p) => p.id !== me.id),
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: field(),
        phase: accepted(),
        classPhase: {
          tasks: [{ code: 'F5J', name: 'Thermal duration', metrics: DURATION_METRICS }],
          penalties: [],
        },
        standings,
        ...competition,
      },
    ],
  })
}

const close = '/competitions/c-1/organise/close'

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

describe('Close', () => {
  it('shows the final standings read-only, with no organiser controls on the table itself', async () => {
    renderApp({ respond: engine().respond, path: close })
    expect(await standingsRows()).toEqual([
      ['1', 'Kiri', '1979.19'],
      ['2', 'Tama', '1000'],
      ['3', 'Aroha', '1000'],
      ['', 'Mere', 'No result yet'],
    ])
    expect(screen.getByText('Provisional')).toBeInTheDocument()
    // Close's read-only rows do not open a pilot's breakdown.
    expect(within(screen.getByRole('table', { name: 'Standings' })).queryByRole('link')).not.toBeInTheDocument()
  })

  it('offers Finalise while provisional and declares with the organiser’s name', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: close })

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

  it('completes every open round and then declares, from beside Yes, finalise', async () => {
    const fake = engine({ finaliseRequiresComplete: true })
    renderApp({ respond: fake.respond, path: close })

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
  })

  it('shows the engine’s count when the class needs more rounds than are flown, with nothing to complete', async () => {
    const fake = engine({
      finaliseNeedsMoreRounds: true,
      phase: { status: 'accepted', rounds: [{ taskRef: 'F5J', groups: [['k-tama', 'k-aroha']], state: 'Complete' }] },
    })
    renderApp({ respond: fake.respond, path: close })

    await standingsRows()
    await userEvent.click(await screen.findByRole('button', { name: 'Finalise…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, finalise' }))

    expect(await screen.findByText(/3 round\(s\) flown to a result, but the class requires 4/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Complete all rounds' })).not.toBeInTheDocument()
  })

  const completeRound = (): Partial<FakeCompetition> => ({
    finaliseNeedsMoreRounds: true,
    phase: { status: 'accepted', rounds: [{ taskRef: 'F5J', groups: [['k-tama', 'k-aroha']], state: 'Complete' }] },
  })

  it('asks for a reason after a minimum refusal, then declares below the minimum and shows the record', async () => {
    const fake = engine(completeRound())
    renderApp({ respond: fake.respond, path: close })

    await standingsRows()
    await userEvent.click(await screen.findByRole('button', { name: 'Finalise…' }))
    // The reason is never offered up front: sent with nothing unmet it is refused.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Yes, finalise' }))

    const reason = await screen.findByRole('textbox', { name: /Why is this being declared below the class minimum/ })
    await userEvent.click(screen.getByRole('button', { name: 'Yes, declare below the minimum' }))
    expect(await screen.findByText(/Give the reason/)).toBeInTheDocument()
    expect(fake.commands).toEqual(['POST /finalise-competition'])

    await userEvent.type(reason, 'Three rounds drawn on purpose')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, declare below the minimum' }))

    expect(await screen.findByText(/^Finalised .* by Pete\.$/)).toBeInTheDocument()
    expect(fake.calls.filter((c) => c.path === '/finalise-competition').map((c) => c.body)).toEqual([
      { competitionRef: { value: 'c-1' }, by: 'Pete' },
      { competitionRef: { value: 'c-1' }, by: 'Pete', belowMinimumReason: 'Three rounds drawn on purpose' },
    ])
    expect(
      await screen.findByText(
        'Declared below the class minimum (3 of 4 rounds). Reason: Three rounds drawn on purpose',
      ),
    ).toBeInTheDocument()
  })

  it('forgets the reason step when the organiser backs out', async () => {
    const fake = engine(completeRound())
    renderApp({ respond: fake.respond, path: close })

    await standingsRows()
    await userEvent.click(await screen.findByRole('button', { name: 'Finalise…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, finalise' }))
    await userEvent.type(await screen.findByRole('textbox'), 'Half typed')
    await userEvent.click(screen.getByRole('button', { name: 'No' }))
    await userEvent.click(screen.getByRole('button', { name: 'Finalise…' }))

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Yes, finalise' })).toBeInTheDocument()
  })

  it('still refuses when no round was flown, even with a reason', async () => {
    const fake = engine({ ...completeRound(), finaliseRoundsFlown: 0 })
    renderApp({ respond: fake.respond, path: close })

    await standingsRows()
    await userEvent.click(await screen.findByRole('button', { name: 'Finalise…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, finalise' }))
    await userEvent.type(await screen.findByRole('textbox'), 'Rained off')
    await userEvent.click(screen.getByRole('button', { name: 'Yes, declare below the minimum' }))

    expect(await screen.findByText(/0 round\(s\) flown to a result, but the class requires 4/)).toBeInTheDocument()
    expect(screen.queryByText(/^Finalised /)).not.toBeInTheDocument()
  })

  it('shows no Finalise once the competition is finalised', async () => {
    const finalisation: Schema<'Finalisation'> = {
      scope: 'Competition',
      revision: 1,
      by: 'Pete',
      at: '2026-10-04T05:00:00Z',
      declaredResults: [
        { competitorRef: { value: 'k-kiri' }, aggregate: 1979.1873141724479, placing: 1, promoted: false },
      ],
    }
    renderApp({ respond: engine({ finalisations: [finalisation] }).respond, path: close })
    expect(await screen.findByText(/^Finalised .* by Pete\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Finalise…' })).not.toBeInTheDocument()
  })

  it('offers Re-finalise after a new tie-break outcome, and declares another revision', async () => {
    const fake = engine({
      finalisations: [
        { scope: 'Competition', revision: 1, by: 'Pete', at: '2026-10-04T05:00:00Z', declaredResults: [] },
      ],
      tieBreakOutcomes: [
        {
          phaseOrdinal: 0,
          directive: { $kind: 'tiebreakFlyoff' },
          placings: [],
          reason: 'Aroha won the fly-off',
          by: 'Pete',
          at: '2026-10-04T06:00:00Z',
        },
      ],
    })
    renderApp({ respond: fake.respond, path: close })

    expect(await screen.findByText(/^Finalised .* by Pete\.$/)).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Re-finalise…' }))
    expect(await screen.findByRole('group', { name: 'Re-finalise this competition?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Yes, re-finalise' }))

    expect(fake.calls.find((c) => c.path === '/finalise-competition')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      by: 'Pete',
    })
    await waitFor(() => expect(fake.firstCompetition.finalisations).toHaveLength(2))
    expect(fake.firstCompetition.finalisations?.[1]?.revision).toBe(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    // The new declaration is now the latest, so there is nothing left to re-declare.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Re-finalise…' })).not.toBeInTheDocument())
  })

  it('shows why a re-finalise was refused when the engine has no new outcome', async () => {
    const fake = engine({
      finalisations: [
        { scope: 'Competition', revision: 1, by: 'Pete', at: '2026-10-04T05:00:00Z', declaredResults: [] },
      ],
      tieBreakOutcomes: [
        {
          phaseOrdinal: 0,
          directive: { $kind: 'tiebreakFlyoff' },
          placings: [],
          reason: 'Aroha won the fly-off',
          by: 'Pete',
          at: '2026-10-04T06:00:00Z',
        },
      ],
      finaliseRefusal: 'finalise.alreadyFinalised',
    })
    renderApp({ respond: fake.respond, path: close })

    await userEvent.click(await screen.findByRole('button', { name: 'Re-finalise…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, re-finalise' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /no new tie-break outcome to declare since the last finalisation/,
    )
  })

  it('still hides Finalise when the tie-break outcome predates the declaration', async () => {
    renderApp({
      respond: engine({
        finalisations: [
          { scope: 'Competition', revision: 1, by: 'Pete', at: '2026-10-04T05:00:00Z', declaredResults: [] },
        ],
        tieBreakOutcomes: [
          {
            phaseOrdinal: 0,
            directive: { $kind: 'tiebreakFlyoff' },
            placings: [],
            reason: 'Fly-off before the declaration',
            by: 'Pete',
            at: '2026-10-04T04:00:00Z',
          },
        ],
      }).respond,
      path: close,
    })
    expect(await screen.findByText(/^Finalised .* by Pete\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /finalise/i })).not.toBeInTheDocument()
  })

  it('offers the ties to settle and records one with the engine’s directive', async () => {
    const fake = engine({
      pendingTies: [{ competitorIds: ['k-tama', 'k-aroha'], sharedPlace: 2, directive: { $kind: 'tiebreakFlyoff' } }],
    })
    renderApp({ respond: fake.respond, path: close })

    const ties = within(await screen.findByRole('region', { name: 'Ties to settle' }))
    expect(ties.getByText('Tie for =2: Tama, Aroha, to be settled by a fly-off.')).toBeInTheDocument()
    await userEvent.click(ties.getByRole('button', { name: 'Record the outcome of the tie for =2' }))
    await userEvent.selectOptions(ties.getByRole('combobox', { name: 'Tama' }), '2')
    await userEvent.selectOptions(ties.getByRole('combobox', { name: 'Aroha' }), '1')
    await userEvent.type(ties.getByRole('textbox', { name: /Reason/ }), 'Aroha won the fly-off')
    await userEvent.click(ties.getByRole('button', { name: 'Record outcome' }))

    await waitFor(() => expect(screen.queryByRole('region', { name: 'Ties to settle' })).not.toBeInTheDocument())
    expect(fake.calls.filter((c) => c.path === '/record-tie-break-outcome').map((c) => c.body)).toEqual([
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
  })

  it('explains the engine’s refusal of a tie outcome', async () => {
    const fake = engine({
      pendingTies: [{ competitorIds: ['k-tama', 'k-aroha'], sharedPlace: 2, directive: { $kind: 'tiebreakFlyoff' } }],
    })
    renderApp({ respond: refusing(fake, '/record-tie-break-outcome', 'auth.forbidden', 403), path: close })

    const ties = within(await screen.findByRole('region', { name: 'Ties to settle' }))
    await userEvent.click(ties.getByRole('button', { name: 'Record the outcome of the tie for =2' }))
    await userEvent.selectOptions(ties.getByRole('combobox', { name: 'Tama' }), '1')
    await userEvent.selectOptions(ties.getByRole('combobox', { name: 'Aroha' }), '2')
    await userEvent.type(ties.getByRole('textbox', { name: /Reason/ }), 'Fly-off')
    await userEvent.click(ties.getByRole('button', { name: 'Record outcome' }))

    expect(await ties.findByRole('alert')).toHaveTextContent('Only organisers can do this.')
  })

  it('is for organisers only', async () => {
    renderApp({ respond: engine({}, tama).respond, path: close })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })
})
