import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { engineAnswering, json, renderApp, type Respond } from '../test/app'
import { READ_RETRIES } from '../common/retry'
import { localToday } from './dates'

type Policy = Schema<'CapturePolicy'> | null
type Summary = Schema<'CompetitionSummary'>
type Competition = Schema<'Competition'>

const tama = { isAuthenticated: true, personId: { value: 'p-tama' }, roles: ['Competitor'], name: 'Tama' }
const pete = { isAuthenticated: true, personId: { value: 'p-pete' }, roles: ['Organiser'], name: 'Pete' }

const today = localToday()

const competitorsOnly: Policy = { mode: 'CompetitorsOnly', capturers: [] }
const organisersOnly: Policy = { mode: 'OrganisersOnly', capturers: [] }

function summary(
  id: string,
  name: string,
  capturePolicy: Policy = competitorsOnly,
  overrides: Partial<Summary> = {},
): Summary {
  return {
    id: { value: id },
    name,
    location: 'Taupō',
    startDate: today,
    endDate: today,
    className: 'F5J',
    classContentHash: 'hash',
    state: 'accepted',
    capturePolicy,
    organiserRef: null,
    ...overrides,
  }
}

/** The engine's folded `/competition` record, with just what these tests need. */
function record(id: string, competitorIds: string[], capturePolicy: Policy = competitorsOnly): Competition {
  return {
    id: { value: id },
    name: id,
    location: 'Taupō',
    startDate: today,
    endDate: today,
    evaluatorVersion: '1',
    competitors: competitorIds.map((personId, i) => ({
      id: { value: `k-${id}-${i}` },
      personRef: { value: personId },
      competitorNumber: i + 1,
      registeredAt: '2026-10-01T00:00:00Z',
      withdrawnAt: null,
    })),
    phases: [],
    adoptedRules: {
      definition: {
        name: '',
        version: '',
        reflight: { entitledScores: 'BetterOf', othersScore: 'BetterOf' },
        phases: [],
        parameters: [],
        penalties: [],
      },
      sourceClassId: '',
      sourceVersion: '',
      adoptedAt: '',
    },
    parameterBindings: [],
    declaredInstruments: null,
    protectionGroups: [],
    scoringTeams: [],
    scoringTeamMemberships: [],
    teamClassification: null,
    protectionGroupMemberships: [],
    capturePolicy,
    allowBackToBacks: false,
    finalisations: [],
    penalties: [],
  }
}

/** The engine, answering `/competition` and `/my-competitions` from the same records. */
function engine(summaries: Summary[], records: Competition[], who: typeof tama): Respond {
  const base = engineAnswering({
    'POST /link-sign-in': () => json({ personId: who.personId }),
    'GET /who-am-i': () => json(who),
    'GET /competitions': () => json(summaries),
    'GET /my-competitions': () =>
      json(
        records.flatMap((r) =>
          (r.competitors ?? [])
            .filter((k) => k.personRef.value === who.personId.value)
            .map((k) => ({ competitionRef: r.id, competitorRef: k.id, withdrawn: k.withdrawnAt != null })),
        ),
      ),
  })
  return (request) => {
    const url = new URL(request.url)
    if (request.method === 'GET' && url.pathname === '/competition') {
      const competition = records.find((r) => r.id.value === url.searchParams.get('Id'))
      return competition
        ? json({ competition, pairwiseCoOccurrence: [] })
        : json({ title: 'competition.notFound', status: 404 }, 404)
    }
    return base(request)
  }
}

describe('the landing (competitor-shell.md WI-2, competitor-refinements.md WI-2)', () => {
  it("goes straight to the Enter tab of today's competition the person is entered in", async () => {
    const { router } = renderApp({
      respond: engine([summary('c-1', 'Taupō Cup')], [record('c-1', ['p-tama'])], tama),
    })

    await waitFor(() => expect(router.state.location.pathname).toBe('/competitions/c-1/enter'))
    expect(await screen.findByRole('heading', { name: 'Your entries' })).toBeInTheDocument()
  })

  it('opens on their own competitions, saying so when there are none, and shows all on request', async () => {
    renderApp({
      respond: engine([summary('c-1', 'Taupō Cup', organisersOnly)], [record('c-1', [], organisersOnly)], tama),
    })

    expect(await screen.findByText('You have no competitions yet.')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Show all competitions' })).not.toBeChecked()
    expect(screen.queryByText('Taupō Cup')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Show all competitions' }))
    expect(await screen.findByText('Taupō Cup')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Show all competitions' })).toBeChecked()
  })

  it("settles on the list when their competitions won't load, says so, and tries again on request", async () => {
    let up = false
    const answer = engine([summary('c-1', 'Taupō Cup', organisersOnly)], [record('c-1', ['p-tama'])], tama)
    const { requests } = renderApp({
      respond: (request) =>
        !up && new URL(request.url).pathname === '/my-competitions'
          ? json({ title: 'down', status: 503 }, 503)
          : answer(request),
    })

    expect(await screen.findByText('Some competitions may be missing')).toBeInTheDocument()
    // It says "Trying again…" until the reads have given up.
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    const reads = () => requests.filter((r) => new URL(r.url).pathname === '/my-competitions').length
    // The landing's read and the list's, each with its retries. Remounting in a
    // loop would have made many more before the list ever settled.
    expect(reads()).toBe(2 * (1 + READ_RETRIES))
    // The alert says it once: nothing under it repeats or contradicts it
    // (screen-polish.md WI-2).
    expect(screen.queryByText("We don't know which competitions you're in.")).not.toBeInTheDocument()
    expect(screen.queryByText(/None of|no competitions/)).not.toBeInTheDocument()

    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Taupō Cup')).toBeInTheDocument()
    expect(screen.queryByText('Some competitions may be missing')).not.toBeInTheDocument()
  })

  it("stays on the list when today's capture policy keeps them from entering scores", async () => {
    const { router } = renderApp({
      respond: engine([summary('c-1', 'Taupō Cup', organisersOnly)], [record('c-1', ['p-tama'], organisersOnly)], tama),
    })

    const card = await screen.findByRole('article', { name: 'Taupō Cup' })
    expect(within(card).queryByRole('link', { name: 'Enter' })).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it("opens the list for an organiser without waiting to hear which competitions they're in", async () => {
    const answer = engine([summary('c-1', 'Taupō Cup')], [], pete)
    renderApp({
      respond: (request) =>
        new URL(request.url).pathname === '/my-competitions' ? new Promise<Response>(() => {}) : answer(request),
    })
    expect(await screen.findByRole('link', { name: 'New competition' })).toBeInTheDocument()
    expect(screen.getByText('Finding your competitions…')).toBeInTheDocument()
  })

  it('leaves an organiser who also competes on the list on a wide screen, with no Enter on the card', async () => {
    const { router } = renderApp({
      respond: engine([summary('c-1', 'Taupō Cup')], [record('c-1', ['p-pete'])], pete),
    })

    const card = await screen.findByRole('article', { name: 'Taupō Cup' })
    expect(within(card).queryByRole('link', { name: 'Enter' })).not.toBeInTheDocument()
    // With no Enter, the card keeps its way in to scoring.
    expect(within(card).getByRole('link', { name: 'Enter scores' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  describe('an organiser who competes, on a narrow screen (organiser-pilot-phone-route.md WI-1)', () => {
    // jsdom matches no media query; this makes the screen narrower than `sm`.
    const wide = window.matchMedia
    beforeEach(() => {
      window.matchMedia = (query) => ({ ...wide(query), matches: query === '(max-width: 47.99em)' })
    })
    afterEach(() => {
      window.matchMedia = wide
    })

    it("goes straight to their entries in today's competition, keeping the organiser frame", async () => {
      const { router } = renderApp({
        respond: engine(
          [summary('c-1', 'Taupō Cup', organisersOnly)],
          [record('c-1', ['p-pete'], organisersOnly)],
          pete,
        ),
      })

      await waitFor(() => expect(router.state.location.pathname).toBe('/competitions/c-1/enter'))
      expect(await screen.findByRole('heading', { name: 'Your entries' })).toBeInTheDocument()
      expect(screen.getByRole('navigation', { name: 'Main', hidden: true })).toBeInTheDocument()
      // The bottom bar offers Enter, so the button above goes on a phone (WI-2).
      expect(screen.getByRole('navigation', { name: 'Competition areas' })).toHaveClass('mantine-visible-from-sm')
    })

    it("waits to hear which competitions they're in before choosing", async () => {
      const answer = engine([summary('c-1', 'Taupō Cup')], [], pete)
      renderApp({
        respond: (request) =>
          new URL(request.url).pathname === '/my-competitions' ? new Promise<Response>(() => {}) : answer(request),
      })

      expect(await screen.findByText("Finding today's competition…")).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'New competition' })).not.toBeInTheDocument()
    })

    it("settles on the list and says so when their competitions won't load", async () => {
      const answer = engine([summary('c-1', 'Taupō Cup')], [record('c-1', ['p-pete'])], pete)
      const { router } = renderApp({
        respond: (request) =>
          new URL(request.url).pathname === '/my-competitions'
            ? json({ title: 'down', status: 503 }, 503)
            : answer(request),
      })

      expect(await screen.findByText('Some competitions may be missing')).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/')
    })

    it('offers Enter on each of their cards when there is more than one today', async () => {
      const { router } = renderApp({
        respond: engine(
          [summary('c-a', 'Cup A'), summary('c-b', 'Cup B')],
          [record('c-a', ['p-pete']), record('c-b', ['p-pete'])],
          pete,
        ),
      })

      const card = await screen.findByRole('article', { name: 'Cup A' })
      expect(within(card).getByRole('link', { name: 'Enter' })).toHaveAttribute('href', '/competitions/c-a/enter')
      expect(within(card).getByRole('link', { name: 'Organise' })).toBeInTheDocument()
      // Enter stands in for it: their entries link on to other pilots' scores.
      expect(within(card).queryByRole('link', { name: 'Enter scores' })).not.toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/')
    })

    it("stays on the list for an organiser who isn't competing", async () => {
      const { router } = renderApp({ respond: engine([summary('c-1', 'Taupō Cup')], [record('c-1', [])], pete) })

      await userEvent.click(await screen.findByRole('switch', { name: 'Show all competitions' }))
      const card = await screen.findByRole('article', { name: 'Taupō Cup' })
      expect(within(card).queryByRole('link', { name: 'Enter' })).not.toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/')
    })
  })

  it('defaults to their competitions when entered in more than one today, and shows all on request', async () => {
    const { router } = renderApp({
      respond: engine(
        [summary('c-a', 'Cup A'), summary('c-b', 'Cup B'), summary('c-x', 'Other Cup', organisersOnly)],
        [record('c-a', ['p-tama']), record('c-b', ['p-tama']), record('c-x', [], organisersOnly)],
        tama,
      ),
    })

    expect(await screen.findByRole('heading', { name: 'Competitions' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    // Their competitions, newest first, and not the one they aren't in.
    expect(screen.getByText('Cup A')).toBeInTheDocument()
    expect(screen.getByText('Cup B')).toBeInTheDocument()
    expect(screen.queryByText('Other Cup')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('switch', { name: 'Show all competitions' }))
    expect(await screen.findByText('Other Cup')).toBeInTheDocument()
  })

  it("offers a direct entry into today's competition they're entered in from the selection list", async () => {
    renderApp({
      respond: engine(
        [summary('c-a', 'Cup A'), summary('c-b', 'Cup B')],
        [record('c-a', ['p-tama']), record('c-b', ['p-tama'])],
        tama,
      ),
    })

    const card = await screen.findByRole('article', { name: 'Cup A' })
    expect(within(card).getByRole('link', { name: 'Enter' })).toHaveAttribute('href', '/competitions/c-a/enter')
    expect(within(card).queryByRole('link', { name: 'Enter scores' })).not.toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Results' })).toBeInTheDocument()
  })
})

describe("the list's switches (my-competitions-by-default.md WI-2)", () => {
  const past = { startDate: '2026-02-01', endDate: '2026-02-02' }
  const byPete = { organiserRef: { value: 'p-pete' } }
  const summaries = [
    summary('c-org', 'Organised Cup', organisersOnly, { ...past, ...byPete }),
    summary('c-in', 'Entered Cup', organisersOnly, { ...past, state: 'finalised' }),
    summary('c-gone', 'Withdrawn Cup', organisersOnly, past),
    summary('c-other', 'Other Cup', organisersOnly, past),
  ]
  const withdrawn = record('c-gone', ['p-pete', 'p-tama'])
  for (const entry of withdrawn.competitors ?? []) entry.withdrawnAt = '2026-01-15T00:00:00Z'
  const records = [record('c-org', []), record('c-in', ['p-pete', 'p-tama']), withdrawn, record('c-other', ['p-aroha'])]
  const flip = (name: string) => userEvent.click(screen.getByRole('switch', { name }))
  const names = () => screen.queryAllByRole('article').map((card) => within(card).getByRole('heading').textContent)
  const showing = (...expected: string[]) => waitFor(() => expect(names().sort()).toEqual([...expected].sort()))

  it('shows an organiser what they are in and what they organise, at any date, and narrows to either', async () => {
    renderApp({ respond: engine(summaries, records, pete), path: '/competitions' })
    await showing('Organised Cup', 'Entered Cup')

    await flip('Competitions I organise')
    await showing('Entered Cup')

    await flip('Competitions I organise')
    await flip("Competitions I'm in")
    await showing('Organised Cup')

    await flip('Show all competitions')
    await showing('Organised Cup', 'Entered Cup', 'Withdrawn Cup', 'Other Cup')
    expect(screen.queryByRole('switch', { name: "Competitions I'm in" })).not.toBeInTheDocument()
  })

  it('offers a competitor no organiser switches, and leaves out one they withdrew from', async () => {
    renderApp({ respond: engine(summaries, records, tama), path: '/competitions' })
    await showing('Entered Cup')
    expect(screen.queryByRole('switch', { name: "Competitions I'm in" })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch', { name: 'Competitions I organise' })).not.toBeInTheDocument()
  })

  it('hides finalised competitions with Only open competitions, theirs or all', async () => {
    renderApp({ respond: engine(summaries, records, pete), path: '/competitions' })
    await showing('Organised Cup', 'Entered Cup')
    expect(screen.getByRole('switch', { name: 'Only open competitions' })).not.toBeChecked()

    await flip('Only open competitions')
    await showing('Organised Cup')
    await flip('Show all competitions')
    await showing('Organised Cup', 'Withdrawn Cup', 'Other Cup')
  })

  it('says why the list is empty, and what would fill it', async () => {
    renderApp({ respond: engine(summaries, records, pete), path: '/competitions' })
    await showing('Organised Cup', 'Entered Cup')

    await flip('Competitions I organise')
    await flip('Only open competitions')
    expect(await screen.findByText("None of the competitions you're in are open.")).toBeInTheDocument()

    await flip("Competitions I'm in")
    expect(screen.getByText(/^Turn on Competitions I'm in or Competitions I organise/)).toBeInTheDocument()
  })

  it('keeps the filters when showing all, after none of their own match', async () => {
    renderApp({
      respond: engine(
        [...summaries, summary('c-w', 'Wellington Cup', organisersOnly, { location: 'Wellington' })],
        records,
        pete,
      ),
      path: '/competitions',
    })
    await showing('Organised Cup', 'Entered Cup')
    await userEvent.type(screen.getByLabelText('Location'), 'well')
    expect(await screen.findByText('None of your competitions match those filters.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Show all competitions' }))
    await showing('Wellington Cup')
    expect(screen.getByLabelText('Location')).toHaveValue('well')
  })

  it('still lists what they organise when their competitions fail to load, and says what is missing', async () => {
    const answer = engine(summaries, records, pete)
    renderApp({
      respond: (request) =>
        new URL(request.url).pathname === '/my-competitions'
          ? json({ title: 'down', status: 503 }, 503)
          : answer(request),
      path: '/competitions',
    })
    expect(await screen.findByText('Some competitions may be missing')).toBeInTheDocument()
    await showing('Organised Cup')

    // With only the organised ones asked for, nothing is missing.
    await flip("Competitions I'm in")
    expect(screen.queryByText('Some competitions may be missing')).not.toBeInTheDocument()
    await showing('Organised Cup')
  })

  it('asks which competitions are theirs once, and reads no competition record', async () => {
    const { requests } = renderApp({ respond: engine(summaries, records, pete) })
    await showing('Organised Cup', 'Entered Cup')
    await flip('Show all competitions')
    await flip('Show all competitions')
    await showing('Organised Cup', 'Entered Cup')
    const paths = requests.map((r) => new URL(r.url).pathname)
    expect(paths.filter((path) => path === '/my-competitions')).toHaveLength(1)
    expect(paths).not.toContain('/competition')
  })
})
