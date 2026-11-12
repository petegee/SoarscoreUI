import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { engineAnswering, json, renderApp, type Respond } from '../test/app'
import { localToday } from './dates'

type Policy = Schema<'CapturePolicy'> | null
type Summary = Schema<'CompetitionSummary'>
type Competition = Schema<'Competition'>

const tama = { isAuthenticated: true, personId: { value: 'p-tama' }, roles: ['Competitor'], name: 'Tama' }
const pete = { isAuthenticated: true, personId: { value: 'p-pete' }, roles: ['Organiser'], name: 'Pete' }

const today = localToday()

const competitorsOnly: Policy = { mode: 'CompetitorsOnly', capturers: [] }
const organisersOnly: Policy = { mode: 'OrganisersOnly', capturers: [] }

function summary(id: string, name: string, capturePolicy: Policy = competitorsOnly): Summary {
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
  }
}

/** The engine's folded `/competition` record, with just what the landing reads. */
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

/** The engine, with `/competition` answered per id (the landing folds each of today's). */
function engine(summaries: Summary[], records: Competition[], who: typeof tama): Respond {
  const base = engineAnswering({
    'POST /link-sign-in': () => json({ personId: who.personId }),
    'GET /who-am-i': () => json(who),
    'GET /competitions': () => json(summaries),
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

  it('shows all competitions when none today is own-first', async () => {
    renderApp({
      respond: engine([summary('c-1', 'Taupō Cup', organisersOnly)], [record('c-1', [], organisersOnly)], tama),
    })

    expect(await screen.findByRole('heading', { name: 'Competitions' })).toBeInTheDocument()
    expect(screen.getByText('Taupō Cup')).toBeInTheDocument()
    // Nothing of theirs to default to: the list shows all.
    expect(screen.getByRole('switch', { name: 'Show all competitions' })).toBeChecked()
  })

  it('leaves an organiser who also competes on the list, not the competitor frame', async () => {
    const { router } = renderApp({
      respond: engine([summary('c-1', 'Taupō Cup')], [record('c-1', ['p-pete'])], pete),
    })

    expect(await screen.findByRole('heading', { name: 'Competitions' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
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
  })
})
