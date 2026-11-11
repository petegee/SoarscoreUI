// Scoring teams on the setup page
// (scoring-teams.md WI-5).

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/errors'
import { renderApp } from '../test/app'
import { FakeEngine, type FakeCompetition, type FakePerson } from '../test/fakeEngine'
import { explainCommandFailure } from '../common/explainCommand'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: ['Competitor'] }
const rangi: FakePerson = { id: 'p-rangi', name: 'Rangi', email: 'rangi@example.org', roles: ['Competitor'] }
const moana: FakePerson = { id: 'p-moana', name: 'Moana', email: 'moana@example.org', roles: ['Competitor'] }
const hine: FakePerson = { id: 'p-hine', name: 'Hine', email: 'hine@example.org', roles: ['Competitor'] }

const field = [tama, aroha].map((person, i) => ({
  id: `k-${person.name.toLowerCase()}`,
  personId: person.id,
  number: i + 1,
  withdrawnAt: null,
}))

/** The Kahu crew, in competitor-number order: Tama #1, Rangi #2, Moana #3, Hine #4. */
const crewPeople = [tama, rangi, moana, hine]
const crewField = crewPeople.map((person, i) => ({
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

/** Kahu defined over the four-person crew; a test says who is in it and who has withdrawn. */
function kahuEngine(competition: Partial<FakeCompetition> = {}) {
  return new FakeEngine(pete, {
    people: crewPeople,
    competitions: [{ id: 'c-1', name: 'Club day', competitors: crewField, scoringTeams: [kahu], ...competition }],
  })
}

/** Kahu team memberships for the named crew members (`tama` → `k-tama`). */
function inKahu(...names: string[]) {
  return names.map((name) => ({
    competitorRef: { value: `k-${name}` },
    teamRef: { value: 'st-1' },
    contributes: true,
  }))
}

const linkedToKahu = { id: { value: 'pg-1' }, name: 'Kahu (team)', scoringTeamRef: { value: 'st-1' } }

function inGroup(groupId: string, ...names: string[]) {
  return names.map((name) => ({ competitorRef: { value: `k-${name}` }, groupRef: { value: groupId } }))
}

const setupPath = '/competitions/c-1/organise/teams'

async function teamBlock(name: string) {
  return within(await screen.findByRole('listitem', { name }))
}

async function protectButton(name: string) {
  return screen.findByRole('button', { name: `Keep this team apart in the draw — ${name}` })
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
    expect(screen.getByRole('combobox', { name: 'Competitor to add to Kahu' })).toBeInTheDocument()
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

    const picker = await screen.findByRole('combobox', { name: 'Competitor to add to Kahu' })
    expect(within(picker).getByRole('option', { name: '2 Aroha' })).toBeInTheDocument()
    expect(within(picker).queryByRole('option', { name: '1 Tama' })).toBeNull()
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
    expect(block.queryByRole('combobox', { name: 'Competitor to add to Kahu' })).toBeNull()
    expect(block.getByText('Everyone entered is already in a team.')).toBeInTheDocument()
  })

  it('says why no one is offered when the field is empty or all withdrawn', async () => {
    renderApp({ respond: engine({ scoringTeams: [kahu], competitors: [] }).respond, path: setupPath })
    expect(await (await teamBlock('Kahu')).findByText('No one is entered yet.')).toBeInTheDocument()
  })

  it('says everyone has withdrawn when no live competitor is left', async () => {
    renderApp({
      respond: engine({
        scoringTeams: [kahu],
        competitors: field.map((competitor) => ({ ...competitor, withdrawnAt: '2026-10-03T01:00:00Z' })),
      }).respond,
      path: setupPath,
    })
    expect(await (await teamBlock('Kahu')).findByText('Everyone entered has withdrawn.')).toBeInTheDocument()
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
    const picker = block.getByRole('combobox', { name: 'Competitor to add to Waka' })
    expect(within(picker).getByRole('option', { name: '2 Aroha' })).toBeInTheDocument()
    expect(within(picker).queryByRole('option', { name: '1 Tama' })).toBeNull()
  })

  it('sends the explicit contributes flag, checked by default', async () => {
    const fake = engine({ scoringTeams: [kahu] })
    renderApp({ respond: fake.respond, path: setupPath })

    const picker = await screen.findByRole('combobox', { name: 'Competitor to add to Kahu' })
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
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Competitor to add to Kahu' }), 'k-tama')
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
    await userEvent.selectOptions(wakaBlock.getByRole('combobox', { name: 'Competitor to add to Waka' }), 'k-tama')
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
    // The engine refuses any assign for a withdrawn competitor, the same-team
    // flip included, so the row offers no flip.
    expect(within(row).queryByRole('button', { name: 'Stop counting Tama toward Kahu' })).toBeNull()
  })
})

/** Answers one command path with an engine refusal; everything else goes to the fake. */
function refusing(fake: FakeEngine, path: string, status: number, code: string) {
  return async (request: Request) =>
    new URL(request.url).pathname === path
      ? new Response(JSON.stringify({ title: code, status }), {
          status,
          headers: { 'Content-Type': 'application/problem+json' },
        })
      : fake.respond(request)
}

describe('team refusals on screen', () => {
  it('explains a clear that lost a race with another organiser', async () => {
    const fake = engine({ scoringTeams: [kahu], scoringTeamMemberships: inKahu('tama') })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await (await teamBlock('Kahu')).findByRole('button', { name: 'Clear Tama from Kahu' }))
    fake.firstCompetition.scoringTeamMemberships = []
    await userEvent.click(screen.getByRole('button', { name: 'Yes, clear Tama from Kahu' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('They hold no team membership to clear. Look again.')
  })

  it('explains an assign for someone who withdrew meanwhile', async () => {
    // A fresh field, since the withdrawal mutates it.
    const fake = engine({ scoringTeams: [kahu], competitors: field.map((competitor) => ({ ...competitor })) })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Competitor to add to Kahu' }), 'k-tama')
    const tamaEntry = fake.firstCompetition.competitors?.find((c) => c.id === 'k-tama')
    if (tamaEntry) tamaEntry.withdrawnAt = '2026-10-03T01:00:00Z'
    await userEvent.click(screen.getByRole('button', { name: 'Add to Kahu' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('They have withdrawn, so they cannot join a team.')
  })

  it('explains a classification change the engine forbids', async () => {
    const fake = engine({ scoringTeams: [kahu] })
    renderApp({ respond: refusing(fake, '/configure-team-classification', 403, 'auth.forbidden'), path: setupPath })

    await userEvent.click(await screen.findByRole('switch', { name: 'Team classification' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save classification' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      explainCommandFailure(new ApiError(403, 'auth.forbidden')),
    )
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
    const nameless = new FakeEngine(
      { ...pete, name: null as unknown as string },
      {
        people: [tama, aroha],
        competitions: [{ id: 'c-1', name: 'Club day', competitors: field, scoringTeams: [kahu] }],
      },
    )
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

  it('confirms a save in a status line', async () => {
    const fake = engine({ scoringTeams: [kahu] })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await screen.findByRole('switch', { name: 'Team classification' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save classification' }))
    expect(await screen.findByText('Saved: team classification is on.')).toHaveAttribute('role', 'status')
    expect(screen.getByRole('switch', { name: 'Team classification' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Save classification' })).toBeDisabled()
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
    expect(await response.json()).toMatchObject({ title: 'assignTeamMembership.competitorAlreadyAssigned' })
    expect(explainCommandFailure(new ApiError(response.status, 'assignTeamMembership.competitorAlreadyAssigned'))).toBe(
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

describe('keeping a team apart in the draw', () => {
  it('creates the group, adds every live member, and sends the exact body', async () => {
    const fake = kahuEngine({ scoringTeamMemberships: inKahu('tama', 'rangi', 'moana') })
    renderApp({ respond: fake.respond, path: setupPath })

    expect((await teamBlock('Kahu')).getByText('Not kept apart in the draw yet.')).toBeInTheDocument()
    expect((await teamBlock('Kahu')).getAllByText('Not kept apart')).toHaveLength(3)

    const marked = fake.calls.length
    const reads = competitionReads(fake)
    const rosters = rosterReads(fake)
    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByText('All 3 live members are kept apart.')).toBeInTheDocument()
    expect((await teamBlock('Kahu')).getAllByText('Kept apart')).toHaveLength(3)
    expect(fake.calls.filter((c) => c.path === '/protect-scoring-team')).toHaveLength(1)
    expect(fake.calls.find((c) => c.path === '/protect-scoring-team')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      teamRef: { value: 'st-1' },
    })

    const group = fake.firstCompetition.protectionGroups?.find((g) => g.scoringTeamRef?.value === 'st-1')
    expect(group?.name).toBe('Kahu (team)')
    const members = (fake.firstCompetition.protectionGroupMemberships ?? [])
      .filter((m) => m.groupRef.value === group?.id.value)
      .map((m) => m.competitorRef.value)
    expect(members).toEqual(['k-tama', 'k-rangi', 'k-moana'])

    // The ordinary protection panel shows the linked group, named as derived.
    const panelGroup = await screen.findByRole('listitem', { name: 'Kahu (team)' })
    expect(within(panelGroup).getByText('keeps the Kahu scoring team apart')).toBeInTheDocument()

    await expectOnlyCompetitionReread(fake, marked, reads)
    expect(rosterReads(fake)).toBe(rosters)
  })

  it('tops up only the member who joined since the last press, with one command', async () => {
    const fake = kahuEngine({ scoringTeamMemberships: inKahu('tama', 'rangi') })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await protectButton('Kahu'))
    expect(await (await teamBlock('Kahu')).findByText('All 2 live members are kept apart.')).toBeInTheDocument()

    // Hine joins the team through the UI after the first press.
    await userEvent.selectOptions(
      (await teamBlock('Kahu')).getByRole('combobox', { name: 'Competitor to add to Kahu' }),
      'k-hine',
    )
    await userEvent.click((await teamBlock('Kahu')).getByRole('button', { name: 'Add to Kahu' }))
    expect(await (await teamBlock('Kahu')).findByText('4 Hine')).toBeInTheDocument()
    expect((await teamBlock('Kahu')).getByText('Kept apart: 2 of 3 live members.')).toBeInTheDocument()
    const hineRow = within((await teamBlock('Kahu')).getByRole('listitem', { name: '4 Hine' }))
    expect(hineRow.getByText('Not kept apart')).toBeInTheDocument()

    const presses = fake.calls.filter((c) => c.path === '/protect-scoring-team').length
    const marked = fake.calls.length
    const reads = competitionReads(fake)
    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByText('All 3 live members are kept apart.')).toBeInTheDocument()
    expect(fake.calls.filter((c) => c.path === '/protect-scoring-team')).toHaveLength(presses + 1)
    expect(fake.calls.filter((c) => c.path === '/protect-scoring-team').at(-1)?.body).toEqual({
      competitionRef: { value: 'c-1' },
      teamRef: { value: 'st-1' },
    })
    const group = fake.firstCompetition.protectionGroups?.find((g) => g.scoringTeamRef?.value === 'st-1')
    const members = (fake.firstCompetition.protectionGroupMemberships ?? [])
      .filter((m) => m.groupRef.value === group?.id.value)
      .map((m) => m.competitorRef.value)
    expect(members).toEqual(['k-tama', 'k-rangi', 'k-hine'])
    await expectOnlyCompetitionReread(fake, marked, reads)
  })

  it('succeeds as a no-op when nothing is missing, changing nothing else', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama', 'rangi', 'moana'),
      protectionGroups: [linkedToKahu],
      protectionGroupMemberships: inGroup('pg-1', 'tama', 'rangi', 'moana'),
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(await (await teamBlock('Kahu')).findByText('All 3 live members are kept apart.')).toBeInTheDocument()
    const before: unknown = JSON.parse(
      JSON.stringify({
        groups: fake.firstCompetition.protectionGroups,
        memberships: fake.firstCompetition.protectionGroupMemberships,
      }),
    )
    const marked = fake.calls.length
    const reads = competitionReads(fake)
    const rosters = rosterReads(fake)

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByRole('status')).toHaveTextContent(
      'Nothing to add — every live member is already kept apart.',
    )
    expect(fake.calls.filter((c) => c.path === '/protect-scoring-team')).toHaveLength(1)
    expect(
      JSON.parse(
        JSON.stringify({
          groups: fake.firstCompetition.protectionGroups,
          memberships: fake.firstCompetition.protectionGroupMemberships,
        }),
      ),
    ).toEqual(before)
    await expectOnlyCompetitionReread(fake, marked, reads)
    expect(rosterReads(fake)).toBe(rosters)
  })

  it('skips withdrawn members, names them from the advisory subjects, and adds the rest', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama', 'rangi', 'moana', 'hine'),
      competitors: crewField.map((k) =>
        k.id === 'k-rangi' || k.id === 'k-hine' ? { ...k, withdrawnAt: '2026-10-03T01:00:00Z' } : k,
      ),
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByText('All 2 live members are kept apart.')).toBeInTheDocument()
    // The UI's own sentences, resolved from subjects[0].id, not the engine's message.
    expect((await teamBlock('Kahu')).getByText('Rangi has withdrawn, so was not kept apart.')).toBeInTheDocument()
    expect((await teamBlock('Kahu')).getByText('Hine has withdrawn, so was not kept apart.')).toBeInTheDocument()
    expect(screen.queryByText('Competitor #2 has withdrawn, so was not kept apart.')).toBeNull()
    expect(screen.queryByText('Competitor #4 has withdrawn, so was not kept apart.')).toBeNull()
    expect(screen.getAllByText(/has withdrawn, so was not kept apart\./)).toHaveLength(2)

    const rangiRow = within((await teamBlock('Kahu')).getByRole('listitem', { name: '2 Rangi' }))
    expect(rangiRow.getByText('Withdrawn')).toBeInTheDocument()
    expect(rangiRow.queryByText('Kept apart')).toBeNull()
    expect(rangiRow.queryByText('Not kept apart')).toBeNull()

    const group = fake.firstCompetition.protectionGroups?.find((g) => g.scoringTeamRef?.value === 'st-1')
    const members = (fake.firstCompetition.protectionGroupMemberships ?? [])
      .filter((m) => m.groupRef.value === group?.id.value)
      .map((m) => m.competitorRef.value)
    expect(members).toEqual(['k-tama', 'k-moana'])
  })

  it('repeats the skipped-member advisories on a no-op press', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama', 'rangi'),
      competitors: crewField.map((k) => (k.id === 'k-rangi' ? { ...k, withdrawnAt: '2026-10-03T01:00:00Z' } : k)),
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await protectButton('Kahu'))
    expect(
      await (await teamBlock('Kahu')).findByText('Rangi has withdrawn, so was not kept apart.'),
    ).toBeInTheDocument()
    const before: unknown = JSON.parse(JSON.stringify(fake.firstCompetition.protectionGroupMemberships))

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByRole('status')).toHaveTextContent(
      'Nothing to add — every live member is already kept apart.',
    )
    // The advisory describes the team's state, so a no-op repeats it.
    expect((await teamBlock('Kahu')).getByText('Rangi has withdrawn, so was not kept apart.')).toBeInTheDocument()
    expect(JSON.parse(JSON.stringify(fake.firstCompetition.protectionGroupMemberships))).toEqual(before)
    expect(fake.calls.filter((c) => c.path === '/protect-scoring-team')).toHaveLength(2)
  })

  it('refuses an all-withdrawn team without creating a group or an advisory', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama', 'rangi'),
      competitors: crewField.map((k) =>
        k.id === 'k-tama' || k.id === 'k-rangi' ? { ...k, withdrawnAt: '2026-10-03T01:00:00Z' } : k,
      ),
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(
      (await teamBlock('Kahu')).getByText('No live members, so there is no one to keep apart.'),
    ).toBeInTheDocument()
    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByRole('alert')).toHaveTextContent(
      'No one on this team is flying, so there is no one to keep apart.',
    )
    expect(fake.calls.find((c) => c.path === '/protect-scoring-team')).toBeDefined()
    expect(fake.firstCompetition.protectionGroups ?? []).toHaveLength(0)
    // A refusal carries no advisories.
    expect((await teamBlock('Kahu')).queryByText(/has withdrawn, so was not kept apart\./)).toBeNull()
  })

  it('refuses an all-withdrawn team without changing its existing linked group', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama', 'rangi'),
      competitors: crewField.map((k) =>
        k.id === 'k-tama' || k.id === 'k-rangi' ? { ...k, withdrawnAt: '2026-10-03T01:00:00Z' } : k,
      ),
      protectionGroups: [linkedToKahu],
      protectionGroupMemberships: inGroup('pg-1', 'tama'),
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByRole('alert')).toHaveTextContent(
      'No one on this team is flying, so there is no one to keep apart.',
    )
    expect(fake.firstCompetition.protectionGroups).toEqual([linkedToKahu])
    expect(fake.firstCompetition.protectionGroupMemberships).toEqual(inGroup('pg-1', 'tama'))
    expect((await teamBlock('Kahu')).queryByText(/has withdrawn, so was not kept apart\./)).toBeNull()
  })

  it('does not adopt a manually created group of the derived name', async () => {
    const fake = engine({
      scoringTeams: [kahu],
      scoringTeamMemberships: inKahu('tama'),
      protectionGroups: [{ id: { value: 'pg-manual' }, name: 'Kahu (team)' }],
      protectionGroupMemberships: inGroup('pg-manual', 'aroha'),
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect((await teamBlock('Kahu')).getByText('Not kept apart in the draw yet.')).toBeInTheDocument()

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByText('The live member is kept apart.')).toBeInTheDocument()
    expect(fake.firstCompetition.protectionGroups).toHaveLength(2)
    const created = fake.firstCompetition.protectionGroups?.find((g) => g.scoringTeamRef?.value === 'st-1')
    expect(created?.name).toBe('Kahu (team) 2')
    // The manual group is untouched; only the linked one holds the team member.
    expect(
      (fake.firstCompetition.protectionGroupMemberships ?? []).filter((m) => m.groupRef.value === 'pg-manual'),
    ).toEqual(inGroup('pg-manual', 'aroha'))
    expect(
      (fake.firstCompetition.protectionGroupMemberships ?? []).filter((m) => m.groupRef.value === created?.id.value),
    ).toEqual(inGroup(created!.id.value!, 'tama'))
    expect(await screen.findByRole('listitem', { name: 'Kahu (team) 2' })).toBeInTheDocument()
  })

  it('restores a member removed in the protection panel on the next press', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama', 'rangi'),
      protectionGroups: [linkedToKahu],
      protectionGroupMemberships: inGroup('pg-1', 'tama', 'rangi'),
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(await (await teamBlock('Kahu')).findByText('All 2 live members are kept apart.')).toBeInTheDocument()

    await userEvent.click(
      within(await screen.findByRole('listitem', { name: 'Kahu (team)' })).getByRole('button', {
        name: 'Remove Tama from Kahu (team)',
      }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Yes, remove Tama from Kahu (team)' }))

    expect(await (await teamBlock('Kahu')).findByText('Kept apart: 1 of 2 live members.')).toBeInTheDocument()
    expect(
      within((await teamBlock('Kahu')).getByRole('listitem', { name: '1 Tama' })).getByText('Not kept apart'),
    ).toBeInTheDocument()

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByText('All 2 live members are kept apart.')).toBeInTheDocument()
    expect(
      within((await teamBlock('Kahu')).getByRole('listitem', { name: '1 Tama' })).getByText('Kept apart'),
    ).toBeInTheDocument()
    const group = fake.firstCompetition.protectionGroups?.find((g) => g.scoringTeamRef?.value === 'st-1')
    const members = (fake.firstCompetition.protectionGroupMemberships ?? [])
      .filter((m) => m.groupRef.value === group?.id.value)
      .map((m) => m.competitorRef.value)
      .sort()
    expect(members).toEqual(['k-rangi', 'k-tama'])
  })

  it('names the team on each action and protects only the team pressed', async () => {
    const fake = engine({
      scoringTeams: [kahu, waka],
      scoringTeamMemberships: [
        { competitorRef: { value: 'k-tama' }, teamRef: { value: 'st-1' }, contributes: true },
        { competitorRef: { value: 'k-aroha' }, teamRef: { value: 'st-2' }, contributes: true },
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(await protectButton('Kahu')).toBeInTheDocument()
    expect(await protectButton('Waka')).toBeInTheDocument()
    expect(await (await teamBlock('Waka')).findByText('Not kept apart in the draw yet.')).toBeInTheDocument()

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByText('The live member is kept apart.')).toBeInTheDocument()
    expect((await teamBlock('Waka')).getByText('Not kept apart in the draw yet.')).toBeInTheDocument()
    expect(fake.firstCompetition.protectionGroups).toHaveLength(1)
    const group = fake.firstCompetition.protectionGroups?.[0]
    expect(group?.scoringTeamRef?.value).toBe('st-1')
    expect(fake.firstCompetition.protectionGroupMemberships).toEqual(inGroup(group!.id.value!, 'tama'))
  })

  const frozenFixtures: Record<string, Partial<FakeCompetition>> = {
    'drawn but unaccepted': { phase: { status: 'drawn', rounds: [] } },
    accepted: { drawAccepted: true },
  }

  for (const [state, competition] of Object.entries(frozenFixtures)) {
    it(`disables the action with the canonical reason and the draw link while ${state}`, async () => {
      const fake = kahuEngine({ scoringTeamMemberships: inKahu('tama'), ...competition })
      renderApp({ respond: fake.respond, path: setupPath })

      const block = await teamBlock('Kahu')
      expect(await protectButton('Kahu')).toBeDisabled()
      // Only keeping apart is frozen; membership itself stays editable.
      expect(
        block.getByText(
          'Keeping apart is frozen while a draw exists. To change who is kept apart, reject the draw first, then redraw.',
        ),
      ).toBeInTheDocument()
      expect(block.getByRole('combobox', { name: 'Competitor to add to Kahu' })).toBeEnabled()
      expect(block.getByRole('link', { name: 'See the draw' })).toHaveAttribute(
        'href',
        '/competitions/c-1/organise/draw',
      )

      await userEvent.click(await protectButton('Kahu'))
      expect(fake.commands).not.toContain('POST /protect-scoring-team')
    })
  }

  it('re-enables the action once the draw is rejected', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama'),
      phase: { status: 'drawn', rounds: [] },
    })
    const { router } = renderApp({ respond: fake.respond, path: setupPath })

    expect(await screen.findByRole('button', { name: 'Keep this team apart in the draw — Kahu' })).toBeDisabled()

    await router.navigate({ to: '/competitions/$competitionId/organise/draw', params: { competitionId: 'c-1' } })
    await userEvent.click(await screen.findByRole('button', { name: 'Reject…' }))
    await userEvent.type(screen.getByRole('textbox', { name: /Why/ }), 'Wrong draw')
    await userEvent.click(screen.getByRole('button', { name: 'Reject the draw' }))
    await screen.findByRole('textbox', { name: 'Rounds' })

    await router.navigate({ to: '/competitions/$competitionId/organise/teams', params: { competitionId: 'c-1' } })
    expect(await screen.findByRole('button', { name: 'Keep this team apart in the draw — Kahu' })).toBeEnabled()
  })

  it('shows Not kept apart for a member missing from the linked group', async () => {
    renderApp({
      respond: kahuEngine({
        scoringTeamMemberships: inKahu('tama', 'rangi'),
        protectionGroups: [linkedToKahu],
        protectionGroupMemberships: inGroup('pg-1', 'tama'),
      }).respond,
      path: setupPath,
    })

    const block = await teamBlock('Kahu')
    expect(block.getByText('Kept apart: 1 of 2 live members.')).toBeInTheDocument()
    expect(within(block.getByRole('listitem', { name: '1 Tama' })).getByText('Kept apart')).toBeInTheDocument()
    expect(within(block.getByRole('listitem', { name: '2 Rangi' })).getByText('Not kept apart')).toBeInTheDocument()
  })

  it('reports a group member who is no longer on the team as reverse drift', async () => {
    renderApp({
      respond: kahuEngine({
        scoringTeamMemberships: inKahu('tama'),
        protectionGroups: [linkedToKahu],
        protectionGroupMemberships: inGroup('pg-1', 'tama', 'moana'),
      }).respond,
      path: setupPath,
    })

    const block = await teamBlock('Kahu')
    expect(block.getByText('The live member is kept apart.')).toBeInTheDocument()
    expect(block.getByText('Moana is kept apart but is no longer on the team.')).toBeInTheDocument()
    // Moana is not a row in this team; the line names her from the roster.
    expect(block.queryByRole('listitem', { name: '3 Moana' })).toBeNull()
  })

  it('does not report a withdrawn member who is already kept apart', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama', 'rangi'),
      competitors: crewField.map((k) => (k.id === 'k-rangi' ? { ...k, withdrawnAt: '2026-10-03T01:00:00Z' } : k)),
      protectionGroups: [linkedToKahu],
      protectionGroupMemberships: inGroup('pg-1', 'tama', 'rangi'),
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByRole('status')).toHaveTextContent(
      'Nothing to add — every live member is already kept apart.',
    )
    expect((await teamBlock('Kahu')).queryByText(/has withdrawn, so was not kept apart\./)).toBeNull()
  })

  it('never removes a group member who has left the team, and still tops up', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama'),
      protectionGroups: [linkedToKahu],
      protectionGroupMemberships: inGroup('pg-1', 'tama', 'moana'),
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(
      await (await teamBlock('Kahu')).findByText('Moana is kept apart but is no longer on the team.'),
    ).toBeInTheDocument()
    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByRole('status')).toBeInTheDocument()
    // Moana is drift, not something the command may drop.
    expect(fake.firstCompetition.protectionGroupMemberships).toEqual(inGroup('pg-1', 'tama', 'moana'))
  })

  it('never renames a linked group whose name is not the derived one', async () => {
    const customLink = { id: { value: 'pg-1' }, name: 'Clubmates', scoringTeamRef: { value: 'st-1' } }
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama'),
      protectionGroups: [customLink],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByText('The live member is kept apart.')).toBeInTheDocument()
    expect(fake.firstCompetition.protectionGroups).toEqual([customLink])
    expect(await screen.findByRole('listitem', { name: 'Clubmates' })).toBeInTheDocument()
  })

  it('shows no state line and refuses a team with no members at all', async () => {
    const fake = kahuEngine()
    renderApp({ respond: fake.respond, path: setupPath })

    const block = await teamBlock('Kahu')
    expect(block.getByText('No one in this team yet.')).toBeInTheDocument()
    expect(block.queryByText('No live members, so there is no one to keep apart.')).toBeNull()

    await userEvent.click(await protectButton('Kahu'))

    expect(await (await teamBlock('Kahu')).findByRole('alert')).toHaveTextContent(
      'No one on this team is flying, so there is no one to keep apart.',
    )
    expect(fake.firstCompetition.protectionGroups ?? []).toHaveLength(0)
  })

  const fallbackMessage = 'Competitor #4 has withdrawn, so was not kept apart.'
  const nullSubjectVariants: {
    label: string
    advisory: { code: string; message: string; subjects?: { kind: string; id: string }[] | null }
  }[] = [
    {
      label: 'subjects null',
      advisory: { code: 'protectScoringTeam.memberSkippedWithdrawn', message: fallbackMessage, subjects: null },
    },
    {
      label: 'subjects absent',
      advisory: { code: 'protectScoringTeam.memberSkippedWithdrawn', message: fallbackMessage },
    },
  ]

  for (const { label, advisory } of nullSubjectVariants) {
    it(`falls back to the advisory message when it carries ${label}`, async () => {
      const fake = kahuEngine({
        scoringTeamMemberships: inKahu('tama'),
        protectWarnings: [advisory],
      })
      renderApp({ respond: fake.respond, path: setupPath })

      await userEvent.click(await protectButton('Kahu'))

      expect(await (await teamBlock('Kahu')).findByText(fallbackMessage)).toBeInTheDocument()
      expect((await teamBlock('Kahu')).queryByRole('alert')).toBeNull()
    })
  }

  it('labels a linked group in the protection panel and leaves its controls usable', async () => {
    renderApp({
      respond: kahuEngine({
        scoringTeamMemberships: inKahu('tama'),
        protectionGroups: [linkedToKahu],
        protectionGroupMemberships: inGroup('pg-1', 'tama'),
      }).respond,
      path: setupPath,
    })

    const group = within(await screen.findByRole('listitem', { name: 'Kahu (team)' }))
    expect(group.getByText('keeps the Kahu scoring team apart')).toBeInTheDocument()
    expect(group.getByRole('button', { name: 'Remove Tama from Kahu (team)' })).toBeInTheDocument()

    await userEvent.selectOptions(group.getByRole('combobox', { name: 'Competitor' }), 'k-rangi')
    await userEvent.click(group.getByRole('button', { name: 'Add to Kahu (team)' }))
    expect(
      await within(await screen.findByRole('listitem', { name: 'Kahu (team)' })).findByText('2 Rangi'),
    ).toBeInTheDocument()
  })

  it('uses the one freeze sentence in the protection panel too', async () => {
    renderApp({
      respond: kahuEngine({
        scoringTeamMemberships: inKahu('tama'),
        protectionGroups: [linkedToKahu],
        protectionGroupMemberships: inGroup('pg-1', 'tama'),
        phase: { status: 'drawn', rounds: [] },
      }).respond,
      path: setupPath,
    })

    const alert = await screen.findByRole('alert', { name: 'Membership is frozen' })
    expect(alert).toHaveTextContent(
      'Membership is frozen while a draw exists. Reject the draw first, then edit, then redraw.',
    )
    expect(within(alert).getByRole('link', { name: 'See the draw' })).toHaveAttribute(
      'href',
      '/competitions/c-1/organise/draw',
    )
    expect(screen.getByText('keeps the Kahu scoring team apart')).toBeInTheDocument()
  })
})

describe('protect-scoring-team refusal wordings', () => {
  const cases: [string, string][] = [
    ['protectScoringTeam.teamNotFound', 'That team is gone. Look again.'],
    ['protectScoringTeam.noLiveMembers', 'No one on this team is flying, so there is no one to keep apart.'],
    [
      'protectScoringTeam.drawExists',
      'Membership is frozen while a draw exists. Reject the draw first, then edit, then redraw.',
    ],
  ]

  for (const [code, wording] of cases) {
    it(`explains ${code} in its own words`, () => {
      expect(explainCommandFailure(new ApiError(400, code))).toBe(wording)
    })
  }

  it('explains a route-level 404 as an engine that needs updating', () => {
    expect(explainCommandFailure(new ApiError(404, 'http.404'))).toBe(
      'SoarScore does not offer this command. The engine may need updating.',
    )
  })

  it('returns a nested ProtectionGroupId in the warnings envelope', async () => {
    const fake = kahuEngine({
      scoringTeamMemberships: inKahu('tama', 'rangi'),
      competitors: crewField.map((k) => (k.id === 'k-rangi' ? { ...k, withdrawnAt: '2026-10-03T01:00:00Z' } : k)),
    })
    const response = await fake.respond(
      new Request('https://engine.test/protect-scoring-team', {
        method: 'POST',
        body: JSON.stringify({
          competitionRef: { value: 'c-1' },
          teamRef: { value: 'st-1' },
        }),
      }),
    )
    expect(response.status).toBe(200)
    const body: unknown = await response.json()
    const anyString: unknown = expect.any(String)
    expect(body).toHaveProperty('value', { value: anyString })
    expect(body).toHaveProperty('warnings.length', 1)
  })

  it('checks the freeze before the team, so a frozen draw reports drawExists', async () => {
    const fake = kahuEngine({
      phase: { status: 'drawn', rounds: [] },
      scoringTeamMemberships: inKahu('tama'),
    })
    const response = await fake.respond(
      new Request('https://engine.test/protect-scoring-team', {
        method: 'POST',
        body: JSON.stringify({
          competitionRef: { value: 'c-1' },
          teamRef: { value: 'st-missing' },
        }),
      }),
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ title: 'protectScoringTeam.drawExists' })
  })

  it('words teamNotFound from its code even though it arrives as 400', async () => {
    const fake = kahuEngine()
    const response = await fake.respond(
      new Request('https://engine.test/protect-scoring-team', {
        method: 'POST',
        body: JSON.stringify({
          competitionRef: { value: 'c-1' },
          teamRef: { value: 'st-missing' },
        }),
      }),
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ title: 'protectScoringTeam.teamNotFound' })
    expect(explainCommandFailure(new ApiError(response.status, 'protectScoringTeam.teamNotFound'))).toBe(
      'That team is gone. Look again.',
    )
  })

  it('refuses a non-organiser with auth.forbidden', async () => {
    const fake = new FakeEngine(tama, { competitions: [{ id: 'c-1', name: 'Club day' }] })
    const response = await fake.respond(
      new Request('https://engine.test/protect-scoring-team', {
        method: 'POST',
        body: JSON.stringify({
          competitionRef: { value: 'c-1' },
          teamRef: { value: 'st-1' },
        }),
      }),
    )
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ title: 'auth.forbidden' })
    expect(fake.firstCompetition.protectionGroups ?? []).toHaveLength(0)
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
