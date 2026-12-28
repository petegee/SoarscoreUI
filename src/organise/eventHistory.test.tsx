import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, type FakeCompetition, type FakePerson } from '../test/fakeEngine'
import { actorLabel, actorPersonIds, eventTitle, formatRecordedAt, NO_PERSON, actorKey } from './eventHistory'
import { at } from '../test/must'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }

function engine(competition: Partial<FakeCompetition> = {}) {
  return new FakeEngine(pete, {
    people: [tama],
    competitions: [
      {
        id: 'c-1',
        name: 'Club day',
        competitors: [{ id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: null }],
        penalties: [
          {
            infractionType: 'Late landing',
            scope: 'Competition',
            competitorRef: null,
            taskRound: null,
            by: 'Pete',
          },
        ],
        entries: [
          {
            id: 'e-1',
            round: 1,
            groupId: 'g-1',
            competitorId: 'k-tama',
            role: 'Original',
            penalties: [
              { infractionType: 'Airspace breach', scope: 'Entry', by: 'Pete' },
              // Recorded before attribution existed.
              { infractionType: 'Early launch', scope: 'Entry', actorId: null },
              // A person the engine can no longer give.
              { infractionType: 'Out of bounds', scope: 'Entry', actorId: 'p-gone' },
            ],
            flights: [],
          },
        ],
        ...competition,
      },
    ],
  })
}

const historyPath = '/competitions/c-1/organise/history'

async function open() {
  const fake = engine()
  renderApp({ respond: fake.respond, path: historyPath })
  await screen.findByText('Penalty recorded (Competition): Late landing')
  return fake
}

async function card(name: string) {
  return within(await screen.findByRole('group', { name }))
}

describe('the competition event history', () => {
  it('shows every event as a card with who did it by name', async () => {
    await open()

    expect(screen.getByRole('heading', { name: 'Event history' })).toBeInTheDocument()
    const competitionCard = await card('Penalty recorded, event 1')
    expect(competitionCard.getByText('Penalty recorded (Competition): Late landing')).toBeInTheDocument()
    expect(competitionCard.getByText('Pete')).toBeInTheDocument()

    // Entry streams carry the engine's label and open on demand.
    await userEvent.click(screen.getByText('Tama (#1) — task-round 0.1.1'))
    expect(await screen.findByText('Penalty recorded (Entry): Airspace breach')).toBeInTheDocument()
    expect((await card('Entry opened, event 1')).getByText('Tama')).toBeInTheDocument()
  })

  it('never shows an id: unnamed and unknown actors read plainly', async () => {
    await open()
    await userEvent.click(screen.getByText('Tama (#1) — task-round 0.1.1'))

    expect(await screen.findByText('Penalty recorded (Entry): Early launch')).toBeInTheDocument()
    expect((await card('Penalty recorded, event 3')).getByText('Who did this wasn’t recorded.')).toBeInTheDocument()
    expect((await card('Penalty recorded, event 4')).getByText('Who did this couldn’t be read.')).toBeInTheDocument()
    expect(screen.queryByText(/p-pete|p-tama|p-gone/)).not.toBeInTheDocument()
  })

  it('numbers people whose names cannot be read, so the picker never repeats a label', async () => {
    const fake = engine({
      entries: [
        {
          id: 'e-1',
          round: 1,
          groupId: 'g-1',
          competitorId: 'k-tama',
          role: 'Original',
          penalties: [
            { infractionType: 'Out of bounds', scope: 'Entry', actorId: 'p-gone' },
            { infractionType: 'Early launch', scope: 'Entry', actorId: 'p-gone-too' },
          ],
          flights: [],
        },
      ],
    })
    renderApp({ respond: fake.respond, path: historyPath })
    await screen.findByText('Penalty recorded (Competition): Late landing')

    const labels = within(screen.getByRole('combobox', { name: 'Done by' }))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(labels).toContain('Unknown person 1 (1)')
    expect(labels).toContain('Unknown person 2 (1)')
    expect(screen.queryByText(/p-gone/)).not.toBeInTheDocument()
  })

  it('offers a retry when the engine refuses the log', async () => {
    const fake = engine()
    const respond = async (request: Request) =>
      new URL(request.url).pathname === '/competition-event-log'
        ? new Response(JSON.stringify({ title: 'auth.forbidden', status: 403 }), {
            status: 403,
            headers: { 'Content-Type': 'application/problem+json' },
          })
        : fake.respond(request)
    renderApp({ respond, path: historyPath })

    expect(await screen.findByText("Couldn't load this")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('shows a person whose lookup fails as unknown, never by id', async () => {
    const fake = engine()
    const respond = async (request: Request) =>
      new URL(request.url).pathname === '/person'
        ? new Response(JSON.stringify({ title: 'http.500', status: 500 }), {
            status: 500,
            headers: { 'Content-Type': 'application/problem+json' },
          })
        : fake.respond(request)
    renderApp({ respond, path: historyPath })

    const competitionCard = await card('Penalty recorded, event 1')
    expect(competitionCard.getByText('Who did this couldn’t be read.')).toBeInTheDocument()
    expect(screen.queryByText(/p-pete|p-tama/)).not.toBeInTheDocument()
  })

  it('filters to one person, and says who is who in the picker', async () => {
    await open()
    await userEvent.click(screen.getByText('Tama (#1) — task-round 0.1.1'))
    await screen.findByText('Penalty recorded (Entry): Early launch')

    const picker = screen.getByRole('combobox', { name: 'Done by' })
    expect(
      within(picker)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Everyone', 'Pete (2)', 'Tama (1)', 'Unknown person 1 (1)', 'No named person (1)'])

    await userEvent.selectOptions(picker, 'Pete (2)')
    expect(await screen.findByText('Penalty recorded (Entry): Airspace breach')).toBeInTheDocument()
    expect(screen.queryByText('Penalty recorded (Entry): Early launch')).not.toBeInTheDocument()
    expect(screen.queryByText(/Entry opened|entered task-round/)).not.toBeInTheDocument()

    await userEvent.selectOptions(picker, 'No named person (1)')
    expect(await screen.findByText('Penalty recorded (Entry): Early launch')).toBeInTheDocument()
    expect(screen.queryByText('Penalty recorded (Entry): Airspace breach')).not.toBeInTheDocument()
  })

  it('searches by a person’s name as well as by the event', async () => {
    await open()
    await userEvent.type(screen.getByRole('textbox', { name: 'Search' }), 'tama')

    // Tama appears only as the actor of the entry's opening.
    expect(await screen.findByText(/entered task-round/)).toBeInTheDocument()
    expect(screen.queryByText('Penalty recorded (Competition): Late landing')).not.toBeInTheDocument()
  })

  it('keeps payloads out until the organiser asks for them', async () => {
    const fake = await open()
    expect(screen.queryByText(/"infractionType": "Late landing"/)).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('switch', { name: 'Show event payloads' }))

    expect(await screen.findByText(/"infractionType": "Late landing"/)).toBeInTheDocument()
    expect(
      fake.calls.some((call) => call.path === '/competition-event-log' && call.query.IncludePayload === 'true'),
    ).toBe(true)
  })

  it('says when nothing matches the filters', async () => {
    await open()
    await userEvent.type(screen.getByRole('textbox', { name: 'Search' }), 'no such event')

    expect(await screen.findByText('No events match those filters.')).toBeInTheDocument()
  })

  it('shows when each event was recorded, in local time', async () => {
    await open()
    const cards = within(screen.getByRole('main')).getAllByRole('group')
    for (const c of cards) expect(c.querySelector('time')).not.toBeNull()
    const first = at(cards, 0).querySelector('time')!
    expect(first.getAttribute('datetime')).toBe('2026-10-03T01:01:00.000Z')
    expect(first.textContent).toBe(formatRecordedAt('2026-10-03T01:01:00.000Z'))
  })

  it('is for organisers only', async () => {
    renderApp({
      respond: new FakeEngine(tama, { competitions: [{ id: 'c-1', name: 'Club day' }] }).respond,
      path: historyPath,
    })

    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })
})

describe('event history wording', () => {
  it('turns the engine’s event names into titles', () => {
    expect(eventTitle('penaltyRecorded')).toBe('Penalty recorded')
    expect(eventTitle('entryOpened')).toBe('Entry opened')
    expect(eventTitle('draw.rejected')).toBe('Draw rejected')
  })

  it('keys and labels actors without ever using an id as a label', () => {
    const person = { kind: 'Person', personId: { value: 'p-1' }, provider: null, subject: null } as const
    const system = { kind: 'System', personId: null, provider: null, subject: null } as const
    expect(actorKey(person)).toBe('p-1')
    expect(actorKey(system)).toBe(NO_PERSON)
    expect(actorKey(null)).toBe(NO_PERSON)
    expect(actorLabel(person, 'Pete')).toBe('Pete')
    expect(actorLabel(person, undefined)).toBe('Unknown person')
    expect(actorLabel(system, undefined)).toBe('SoarScore (automatic)')
    expect(actorLabel(null, undefined)).toBe('Not recorded')
  })

  it('lists each person once', () => {
    const by = (id: string | null) => ({
      version: 1,
      name: 'x',
      summary: null,
      payload: null,
      recordedAt: '2026-10-03T01:00:00Z',
      actor: id ? { kind: 'Person' as const, personId: { value: id }, provider: null, subject: null } : null,
    })
    const stream = (events: ReturnType<typeof by>[]) => ({ streamId: 's', kind: 'entry', label: null, events })
    expect(actorPersonIds([stream([by('a'), by(null), by('b')]), stream([by('a')])])).toEqual(['a', 'b'])
  })
})
