// The results screens no other journey visits, against the real engine
// (e2e-results-drill-down.md WI-1): a task-round's results, a pilot's results
// and the team standings. Every number asserted is one the engine sent and
// the app shows; the test adds none up (law 3). The expected placings follow
// from the times recorded, which is the engine's to rank.

import type { Page } from '@playwright/test'
import { engineAs } from './engine-api'
import { expect, test } from './fixtures'
import { signIn } from './personas'

// The labels below are the F5J definition's; another class needs its own.
/** Opens `pilot`'s entry in round 1, group 1 from the score list and records one flight. */
async function recordFlight(page: Page, competitionPath: string, pilot: string, minutes: string): Promise<void> {
  await page.goto(`${competitionPath}/score`)
  await page.getByRole('link', { name: /^Round 1 - / }).click()
  await page
    .getByRole('navigation', { name: 'Group 1' })
    .getByRole('link', { name: new RegExp(`^${pilot}\\b`) })
    .click()
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill(minutes)
  await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill('0')
  await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('0')
  await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('0')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
}

test('standings drill down to a task-round, a pilot and the team standings, as the engine sent them', async ({
  page,
  drawnCompetition,
}) => {
  const { path: competitionPath, id } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Pete', 'Tama', 'Mere'],
  })
  const standings = page.getByRole('table', { name: 'Standings', exact: true })
  const scoreOf = async (pilot: string): Promise<string> =>
    (
      (await standings
        .getByRole('row', { name: new RegExp(`^\\d+\\s+${pilot}`) })
        .locator('td')
        .last()
        .textContent()) ?? ''
    ).trim()

  await test.step('three flights are recorded, Pete best and Mere last', async () => {
    await signIn(page, 'Pete')
    await recordFlight(page, competitionPath, 'Pete', '9')
    await recordFlight(page, competitionPath, 'Tama', '7')
    await recordFlight(page, competitionPath, 'Mere', '5')
  })

  // Scoring teams are set up through the engine, as the Teams screen would
  // (Pete is excluded from counting although he is the best placed).
  await test.step('a team of Pete, who does not count, and Tama is set up and classification turned on', async () => {
    const pete = engineAs('Pete')
    const roster = await pete.query('/competition-roster', { CompetitionRef: id })
    const refOf = (name: string) => {
      const entry = roster.entries.find((e) => e.name === name)
      if (!entry) throw new Error(`${name} is not on the roster`)
      return entry.competitorRef
    }
    const competitionRef = { value: id }
    const team = await pete.command('/define-scoring-team', { competitionRef, name: 'Lakeside' })
    const teamRef = team.value
    await pete.command('/assign-scoring-team-membership', {
      competitionRef,
      competitorRef: refOf('Pete'),
      teamRef,
      contributes: false,
    })
    await pete.command('/assign-scoring-team-membership', {
      competitionRef,
      competitorRef: refOf('Tama'),
      teamRef,
      contributes: true,
    })
    await pete.command('/configure-team-classification', { competitionRef, enabled: true, by: 'Pete' })
  })

  let peteScore = ''
  let tamaScore = ''
  let mereScore = ''
  await test.step('Standings shows the engine’s placings', async () => {
    await page.goto(`${competitionPath}/results`)
    const rows = standings.getByRole('row')
    await expect(rows.nth(1)).toContainText('Pete')
    await expect(rows.nth(2)).toContainText('Tama')
    await expect(rows.nth(3)).toContainText('Mere')
    peteScore = await scoreOf('Pete')
    tamaScore = await scoreOf('Tama')
    mereScore = await scoreOf('Mere')
    expect(peteScore).not.toBe('')
    expect(tamaScore).not.toBe('')
  })

  await test.step('the team standings count Tama and leave out Pete, who is not eligible', async () => {
    const teams = page.getByRole('table', { name: 'Team standings' })
    const row = teams.getByRole('row', { name: /Lakeside/ })
    await expect(row).toContainText('Counting: Tama')
    // The engine's team total is shown, as sent.
    await expect(row.locator('td').last()).toHaveText(/\d/)
    await expect(row).not.toContainText('Pete')
  })

  await test.step('a task-round’s results show the group’s scores as sent', async () => {
    await page
      .getByRole('navigation', { name: 'Rounds' })
      .getByRole('link', { name: /^Round 1 - / })
      .click()
    await expect(page.getByText(/Raw is the points before normalising/)).toBeVisible()
    const group = page.getByRole('table', { name: /Group 1/ })
    await expect(group.getByRole('row', { name: /^Pete/ })).toContainText(peteScore)
    await expect(group.getByRole('row', { name: /^Tama/ })).toContainText(tamaScore)
    await expect(group.getByRole('row', { name: /^Mere/ })).toContainText(mereScore)
    await page.getByRole('link', { name: '← Standings' }).click()
    await expect(standings).toBeVisible()
  })

  await test.step('a pilot’s results show their place, score and task-round', async () => {
    await standings.getByRole('link', { name: /^Tama/ }).click()
    await expect(page.getByRole('heading', { name: 'Tama' })).toBeVisible()
    // The same place and score the standings row carried.
    await expect(page.getByText(`· ${tamaScore}`)).toBeVisible()
    const rounds = page.getByRole('table', { name: 'Pilot results' })
    await expect(rounds.getByRole('row').nth(1)).toContainText('Round 1')
    await expect(rounds.getByRole('row').nth(1)).toContainText('Group 1')
    await expect(rounds.getByRole('row').nth(1)).toContainText(/Raw .* · Score /)
  })
})
