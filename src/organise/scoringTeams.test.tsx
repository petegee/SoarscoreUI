// Scoring teams on the setup page
// (kanban/in-progress/scoring-teams.md WI-5).

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { renderApp } from '../test/app'
import { FakeEngine, type FakeCompetition, type FakePerson } from '../test/fakeEngine'
import { explainCommandFailure } from './explainCommand'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: ['Competitor'] }

const field = [tama, aroha].map((person, i) => ({
  id: `k-${person.name.toLowerCase()}`,
  personId: person.id,
  number: i + 1,
  withdrawnAt: null,
}))

const kahu = { id: { value: 'st-1' }, name: 'Kahu' }
const waka = { id: { value: 'st-2' }, name: 'Waka' }

function engine(competition: Partial<FakeCompetition> = {}) {
  return new FakeEngine(pete, {
    people: [tama, aroha],
    competitions: [{ id: 'c-1', name: 'Club day', competitors: field, ...competition }],
  })
}

const setupPath = '/competitions/c-1/organise'

async function teamBlock(name: string) {
  return within(await screen.findByRole('listitem', { name }))
}

/** The ScoringTeamsPanel's own section, via its heading (the setup form renders its own attribution line). */
async function panelSection() {
  const heading = await screen.findByRole('heading', { name: 'Scoring teams' })
  const section = heading.parentElement?.parentElement
  if (!section) throw new Error('Scoring teams section not found')
  return within(section)
}

function competitionReads(fake: FakeEngine): number {
  return fake.calls.filter((c) => c.method === 'GET' && c.path === '/competition').length
}

function rosterReads(fake: FakeEngine): number {
  return fake.calls.filter((c) => c.method === 'GET' && c.path === '/competition-roster').length
}

/** Every GET after the mark re-reads the competition, and nothing else. */
async function expectOnlyCompetitionReread(fake: FakeEngine, marked: number, before: number) {
  await waitFor(() => expect(competitionReads(fake)).toBeGreaterThan(before))
  const fresh = fake.calls.slice(marked).filter((c) => c.method === 'GET')
  expect(fresh.length).toBeGreaterThan(0)
  expect(fresh.every((c) => c.path === '/competition')).toBe(true)
}

describe('defining a scoring team', () => {
  it('sends one command, clears the input, and re-reads the competition', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await screen.findByRole('textbox', { name: 'Team name' })
    const marked = fake.calls.length
    const reads = competitionReads(fake)
    const rosters = rosterReads(fake)
    await userEvent.type(screen.getByRole('textbox', { name: 'Team name' }), 'Kahu')
    await userEvent.click(screen.getByRole('button', { name: 'Add team' }))

    expect(await screen.findByText('Kahu')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/define-scoring-team')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      name: 'Kahu',
    })
    expect(screen.getByRole('textbox', { name: 'Team name' })).toHaveValue('')
    await expectOnlyCompetitionReread(fake, marked, reads)
    expect(rosterReads(fake)).toBe(rosters)
  })

  it('sends a blank name and explains the refusal in its own words', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await screen.findByRole('button', { name: 'Add team' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Give the team a name.')
    expect(fake.calls.find((c) => c.path === '/define-scoring-team')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      name: '',
    })
  })

  it('refuses a taken name without regard to case', async () => {
    const fake = engine({ scoringTeams: [kahu] })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Team name' }), 'kahu')
    await userEvent.click(screen.getByRole('button', { name: 'Add team' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('There is already a scoring team with this name.')
  })

  it('lets a protection group share the name', async () => {
    const fake = engine({ protectionGroups: [{ id: { value: 'pg-1' }, name: 'Kahu' }] })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.type(await screen.findByRole('textbox', { name: 'Team name' }), 'Kahu')
    await userEvent.click(screen.getByRole('button', { name: 'Add team' }))

    expect(await screen.findByRole('list', { name: 'Scoring teams' })).toHaveTextContent('Kahu')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('empty states', () => {
  it('shows the no-teams state with the define form visible', async () => {
    renderApp({ respond: engine().respond, path: setupPath })

    expect(await screen.findByText('No teams defined yet.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Team name' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add team' })).toBeInTheDocument()
  })

  it('shows the per-team empty state with the picker visible', async () => {
    renderApp({ respond: engine({ scoringTeams: [kahu] }).respond, path: setupPath })

    expect(await screen.findByText('No one in this team yet.')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Competitor' })).toBeInTheDocument()
  })
})

describe('assigning members', () => {
  it('never offers withdrawn competitors in the picker', async () => {
    renderApp({
      respond: engine({
        scoringTeams: [kahu],
        competitors: [
          { id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: '2026-10-03T01:00:00Z' },
          { id: 'k-aroha', personId: 'p-aroha', number: 2, withdrawnAt: null },
        ],
      }).respond,
      path: setupPath,
    })

    const picker = await screen.findByRole('combobox', { name: 'Competitor' })
    expect(within(picker).getByRole('option', { name: 'Aroha' })).toBeInTheDocument()
    expect(within(picker).queryByRole('option', { name: 'Tama' })).toBeNull()
  })

  it('never offers already-teamed competitors, saying so when no one is left', async () => {
    renderApp({
      respond: engine({
        scoringTeams: [kahu, waka],
        scoringTeamMemberships: [
          { competitorRef: { value: 'k-tama' }, teamRef: { value: 'st-1' }, contributes: true },
          { competitorRef: { value: 'k-aroha' }, teamRef: { value: 'st-2' }, contributes: true },
        ],
      }).respond,
      path: setupPath,
    })

    const block = await teamBlock('Kahu')
    expect(block.queryByRole('combobox', { name: 'Competitor' })).toBeNull()
    expect(block.getByText('Everyone entered is already in a team.')).toBeInTheDocument()
  })

  it('excludes a member of one team from the other teams picker', async () => {
    renderApp({
      respond: engine({
        scoringTeams: [kahu, waka],
        scoringTeamMemberships: [{ competitorRef: { value: 'k-tama' }, teamRef: { value: 'st-1' }, contributes: true }],
      }).respond,
      path: setupPath,
    })

    const block = await teamBlock('Waka')
    const picker = block.getByRole('combobox', { name: 'Competitor' })
    expect(within(picker).getByRole('option', { name: 'Aroha' })).toBeInTheDocument()
    expect(within(picker).queryByRole('option', { name: 'Tama' })).toBeNull()
  })

  it('sends the explicit contributes flag, checked by default', async () => {
    const fake = engine({ scoringTeams: [kahu] })
    renderApp({ respond: fake.respond, path: setupPath })

    const picker = await screen.findByRole('combobox', { name: 'Competitor' })
    expect(screen.getByRole('checkbox', { name: 'Counts toward the team' })).toBeChecked()
    const marked = fake.calls.length
    const reads = competitionReads(fake)
    await userEvent.selectOptions(picker, 'k-tama')
    await userEvent.click(screen.getByRole('button', { name: 'Add to Kahu' }))

    expect(await (await teamBlock('Kahu')).findByText('1 Tama')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/assign-scoring-team-membership')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      competitorRef: { value: 'k-tama' },
      teamRef: { value: 'st-1' },
      contributes: true,
    })
    await expectOnlyCompetitionReread(fake, marked, reads)
  })

  it('sends contributes false when the checkbox is cleared', async () => {
    const fake = engine({ scoringTeams: [kahu] })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Counts toward the team' }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Competitor' }), 'k-tama')
    await userEvent.click(screen.getByRole('button', { name: 'Add to Kahu' }))

    expect(await (await teamBlock('Kahu')).findByText('Not counting')).toBeInTheDocument()
    expect(fake.calls.find((c) => c.path === '/assign-scoring-team-membership')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      competitorRef: { value: 'k-tama' },
      teamRef: { value: 'st-1' },
      contributes: false,
    })
  })

  it('flips eligibility as one same-team assign with the flipped flag', async () => {
    const fake = engine({
      scoringTeams: [kahu],
      scoringTeamMemberships: [{ competitorRef: { value: 'k-tama' }, teamRef: { value: 'st-1' }, contributes: true }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const block = await teamBlock('Kahu')
    expect(block.getByText('Counting')).toBeInTheDocument()
    const marked = fake.calls.length
    const reads = competitionReads(fake)
    await userEvent.click(block.getByRole('button', { name: 'Stop counting Tama toward Kahu' }))

    expect(fake.calls.filter((c) => c.path === '/assign-scoring-team-membership')).toHaveLength(1)
    expect(fake.calls.find((c) => c.path === '/assign-scoring-team-membership')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      competitorRef: { value: 'k-tama' },
      teamRef: { value: 'st-1' },
      contributes: false,
    })
    expect(await (await teamBlock('Kahu')).findByText('Not counting')).toBeInTheDocument()
    expect((await teamBlock('Kahu')).getByRole('button', { name: 'Count Tama toward Kahu' })).toBeInTheDocument()
    await expectOnlyCompetitionReread(fake, marked, reads)
  })

  it('moves a competitor between teams as clear then assign, two separate commands', async () => {
    const fake = engine({
      scoringTeams: [kahu, waka],
      scoringTeamMemberships: [{ competitorRef: { value: 'k-tama' }, teamRef: { value: 'st-1' }, contributes: true }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await (await teamBlock('Kahu')).findByRole('button', { name: 'Clear Tama from Kahu' }))
    await userEvent.click(screen.getByRole('button', { name: 'Yes, clear Tama from Kahu' }))
    expect(await (await teamBlock('Kahu')).findByText('No one in this team yet.')).toBeInTheDocument()

    const wakaBlock = await teamBlock('Waka')
    await userEvent.selectOptions(wakaBlock.getByRole('combobox', { name: 'Competitor' }), 'k-tama')
    await userEvent.click(wakaBlock.getByRole('button', { name: 'Add to Waka' }))
    expect(await (await teamBlock('Waka')).findByText('1 Tama')).toBeInTheDocument()

    const move = fake.commands.filter(
      (c) => c === 'POST /clear-scoring-team-membership' || c === 'POST /assign-scoring-team-membership',
    )
    expect(move).toEqual(['POST /clear-scoring-team-membership', 'POST /assign-scoring-team-membership'])
    expect(fake.calls.find((c) => c.path === '/assign-scoring-team-membership')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      competitorRef: { value: 'k-tama' },
      teamRef: { value: 'st-2' },
      contributes: true,
    })
  })
})

describe('clearing membership', () => {
  it('clears only after the two-step confirm, sending the exact body', async () => {
    const fake = engine({
      scoringTeams: [kahu],
      scoringTeamMemberships: [{ competitorRef: { value: 'k-tama' }, teamRef: { value: 'st-1' }, contributes: true }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await (await teamBlock('Kahu')).findByRole('button', { name: 'Clear Tama from Kahu' }))
    expect(fake.commands).not.toContain('POST /clear-scoring-team-membership')
    expect(screen.getByText('Clear Tama from Kahu?')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'No' }))
    expect(fake.commands).not.toContain('POST /clear-scoring-team-membership')
    expect((await teamBlock('Kahu')).getByText('1 Tama')).toBeInTheDocument()

    await userEvent.click((await teamBlock('Kahu')).getByRole('button', { name: 'Clear Tama from Kahu' }))
    const marked = fake.calls.length
    const reads = competitionReads(fake)
    await userEvent.click(screen.getByRole('button', { name: 'Yes, clear Tama from Kahu' }))

    expect(fake.calls.find((c) => c.path === '/clear-scoring-team-membership')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      competitorRef: { value: 'k-tama' },
    })
    expect(await screen.findByText('No one in this team yet.')).toBeInTheDocument()
    await expectOnlyCompetitionReread(fake, marked, reads)
  })

  it('keeps a member withdrawn after assignment listed with a Withdrawn badge, offering Clear', async () => {
    renderApp({
      respond: engine({
        scoringTeams: [kahu],
        scoringTeamMemberships: [{ competitorRef: { value: 'k-tama' }, teamRef: { value: 'st-1' }, contributes: true }],
        competitors: [
          { id: 'k-tama', personId: 'p-tama', number: 1, withdrawnAt: '2026-10-03T01:00:00Z' },
          { id: 'k-aroha', personId: 'p-aroha', number: 2, withdrawnAt: null },
        ],
      }).respond,
      path: setupPath,
    })

    const row = await (await teamBlock('Kahu')).findByRole('listitem', { name: '1 Tama' })
    expect(within(row).getByText('Withdrawn')).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Clear Tama from Kahu' })).toBeInTheDocument()
  })
})

describe('team classification', () => {
  it('sends enabled and by in one command, recorded as the organiser', async () => {
    const fake = engine({ scoringTeams: [kahu] })
    renderApp({ respond: fake.respond, path: setupPath })

    const panel = await panelSection()
    expect(panel.getByText('Recorded as Pete.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('switch', { name: 'Team classification' }))
    const marked = fake.calls.length
    const reads = competitionReads(fake)
    await userEvent.click(screen.getByRole('button', { name: 'Save classification' }))

    expect(fake.calls.find((c) => c.path === '/configure-team-classification')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      enabled: true,
      by: 'Pete',
    })
    await expectOnlyCompetitionReread(fake, marked, reads)
  })

  it('falls back to a Your name input when no name is known, requiring it first', async () => {
    const nameless = new FakeEngine({ ...pete, name: null as unknown as string }, {
      people: [tama, aroha],
      competitions: [{ id: 'c-1', name: 'Club day', competitors: field, scoringTeams: [kahu] }],
    })
    renderApp({ respond: nameless.respond, path: setupPath })

    const panel = await panelSection()
    const input = panel.getByRole('textbox', { name: 'Your name' })
    await userEvent.click(screen.getByRole('switch', { name: 'Team classification' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save classification' }))

    expect(panel.getByRole('alert')).toHaveTextContent('Give your name so the record shows who did this.')
    expect(nameless.commands).not.toContain('POST /configure-team-classification')

    await userEvent.type(input, 'Pete')
    await userEvent.click(screen.getByRole('button', { name: 'Save classification' }))
    expect(nameless.calls.find((c) => c.path === '/configure-team-classification')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      enabled: true,
      by: 'Pete',
    })
  })

  it('disables with one command, keeping history', async () => {
    const fake = engine({
      scoringTeams: [kahu],
      teamClassification: { enabled: true, method: 'bestThreeScoreSum' },
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const toggle = await screen.findByRole('switch', { name: 'Team classification' })
    expect(toggle).toBeChecked()
    await userEvent.click(toggle)
    await userEvent.click(screen.getByRole('button', { name: 'Save classification' }))

    expect(fake.calls.find((c) => c.path === '/configure-team-classification')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      enabled: false,
      by: 'Pete',
    })
  })

  it('renders nothing class-specific', async () => {
    renderApp({
      respond: engine({
        scoringTeams: [kahu],
        teamClassification: { enabled: true, method: 'bestThreeScoreSum' },
      }).respond,
      path: setupPath,
    })

    await screen.findByRole('switch', { name: 'Team classification' })
    expect(screen.queryByText(/bestThreeScoreSum/)).toBeNull()
    expect(screen.queryByText(/method/i)).toBeNull()
  })
})

describe('scoring-team refusal wordings', () => {
  const cases: [string, string][] = [
    ['defineScoringTeam.nameBlank', 'Give the team a name.'],
    ['defineScoringTeam.nameTaken', 'There is already a scoring team with this name.'],
    ['assignTeamMembership.teamNotFound', 'That team is gone. Look again.'],
    ['assignTeamMembership.competitorNotFound', 'That competitor is gone. Look again.'],
    ['assignTeamMembership.competitorWithdrawn', 'They have withdrawn, so they cannot join a team.'],
    [
      'assignTeamMembership.competitorAlreadyAssigned',
      'They are already in another team. Clear that membership first.',
    ],
    ['clearTeamMembership.membershipNotFound', 'They hold no team membership to clear. Look again.'],
    ['configureTeamClassification.byBlank', 'Give your name so the record shows who did this.'],
  ]

  for (const [code, wording] of cases) {
    it(`explains ${code} in its own words`, () => {
      expect(explainCommandFailure(new ApiError(400, code))).toBe(wording)
    })
  }

  it('refuses a cross-team assign in the engine words', async () => {
    const fake = engine({
      scoringTeams: [kahu, waka],
      scoringTeamMemberships: [{ competitorRef: { value: 'k-tama' }, teamRef: { value: 'st-1' }, contributes: true }],
    })
    const response = await fake.respond(
      new Request('https://engine.test/assign-scoring-team-membership', {
        method: 'POST',
        body: JSON.stringify({
          competitionRef: { value: 'c-1' },
          competitorRef: { value: 'k-tama' },
          teamRef: { value: 'st-2' },
          contributes: true,
        }),
      }),
    )
    expect(response.status).toBe(400)
    const problem = await response.json()
    expect(problem.title).toBe('assignTeamMembership.competitorAlreadyAssigned')
    expect(explainCommandFailure(new ApiError(response.status, problem.title))).toBe(
      'They are already in another team. Clear that membership first.',
    )
  })

  it('re-assigns the same team with a flipped flag instead of refusing', async () => {
    const fake = engine({
      scoringTeams: [kahu],
      scoringTeamMemberships: [{ competitorRef: { value: 'k-tama' }, teamRef: { value: 'st-1' }, contributes: true }],
    })
    const response = await fake.respond(
      new Request('https://engine.test/assign-scoring-team-membership', {
        method: 'POST',
        body: JSON.stringify({
          competitionRef: { value: 'c-1' },
          competitorRef: { value: 'k-tama' },
          teamRef: { value: 'st-1' },
          contributes: false,
        }),
      }),
    )
    expect(response.status).toBe(200)
  })
})

describe('access', () => {
  it('is for organisers only', async () => {
    renderApp({
      respond: new FakeEngine(tama, { competitions: [{ id: 'c-1', name: 'Club day' }] }).respond,
      path: setupPath,
    })
    expect(await screen.findByText('Organising is for organisers')).toBeInTheDocument()
  })
})
