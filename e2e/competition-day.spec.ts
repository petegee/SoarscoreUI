// A competition day against the real engine (e2e-against-the-real-engine.md
// WI-4): an organiser sets up and draws a competition, a competitor scores a
// flight and sees the engine's result, someone not entered is kept out, and
// the standings show the result.

import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test'
import { signIn, type Persona } from './personas'

test('an organiser sets up and draws, a competitor scores a flight, and the standings show it', async ({
  page,
  browser,
}, testInfo) => {
  // Each project makes its own competition in the run's one database.
  const name = `E2E open (${testInfo.project.name})`
  let competitionPath = ''

  await test.step('the organiser creates the competition', async () => {
    await signIn(page, 'Pete')
    await page.goto('/organise/new-competition')
    await page.getByRole('textbox', { name: 'Name' }).fill(name)
    await page.getByRole('textbox', { name: 'Location' }).fill('Taupō')
    await page.getByRole('combobox', { name: /^Class/ }).click()
    await page.getByRole('option', { name: 'F5J · RC Electric Powered Thermal Duration Gliders', exact: true }).click()
    await page.getByRole('button', { name: 'Create' }).click()
    await expect(page).toHaveURL(/\/competitions\/[^/]+\/organise$/)
    competitionPath = new URL(page.url()).pathname.replace(/\/organise$/, '')
  })

  await test.step('the organiser enters two competitors and lets only competitors score', async () => {
    const competitors = page.getByRole('list', { name: 'Competitors' })
    for (const person of ['Tama', 'Pete']) {
      await page.getByRole('textbox', { name: 'Enter someone' }).fill(person)
      await page.getByRole('button', { name: 'Search' }).click()
      await page.getByRole('button', { name: `Enter ${person}` }).click()
      await expect(competitors.getByRole('listitem', { name: person })).toBeVisible()
    }
    await page.getByRole('radio', { name: 'Only competitors in this competition' }).check()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    // Read back from the engine, not from the radio just clicked.
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Only competitors in this competition' })).toBeChecked()
  })

  await test.step('the organiser draws one round and accepts it', async () => {
    await page.getByRole('link', { name: 'Make the draw' }).click()
    await page.getByRole('textbox', { name: 'Rounds' }).fill('1')
    await page.getByRole('button', { name: 'Draw' }).click()
    // Two pilots are fewer than the class's advisory group size: the engine
    // draws anyway and records why.
    await expect(page.getByRole('alert', { name: 'SoarScore drew this with warnings' })).toBeVisible()
    const group = page.getByRole('list', { name: 'Round 1, group 1' })
    await expect(group.getByRole('listitem')).toHaveCount(2)
    await expect(group).toContainText('Tama')
    await expect(group).toContainText('Pete')
    await page.getByRole('button', { name: 'Accept…' }).click()
    await page.getByRole('group', { name: 'Accept this draw?' }).getByRole('button', { name: 'Yes, accept' }).click()
    await expect(page.getByText('Accepted', { exact: true })).toBeVisible()
  })

  await test.step('a competitor scores her own flight on her phone and sees the engine’s result', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await tama.goto(`${competitionPath}/score`)
      await tama.getByRole('link', { name: /^Round 1 · .* 2 of 2 not recorded$/ }).click()
      await tama.getByRole('navigation', { name: 'Group 1' }).getByRole('link', { name: /Tama/ }).click()

      const flight = tama.getByRole('group', { name: 'Flight 1' })
      await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill('8')
      await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill('32')
      await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('150')
      await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('2')
      await tama.getByRole('button', { name: 'Save' }).click()

      await expect(tama.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
      // The engine's numbers, as it sent them, from its seeded F5J class
      // (SoarScore2 tools/Soarscore.SeedData/json/30-f5j.json): 512 s flown,
      // less 75 for the 150 m start, plus 45 for a 2 m landing is 482, and as
      // the only pilot recorded in the group she normalises to 1000.
      const result = tama.getByRole('region', { name: "SoarScore's result" })
      await expect(result).toContainText('before normalising in the group')
      // The score, then the score before normalising: each exactly.
      await expect(result.locator('strong')).toHaveText(['1000', '482'])
    })
  })

  await test.step('someone not entered is told they can’t score', async () => {
    await onAnotherPhone(browser, testInfo, 'FieldRig', async (rig) => {
      await rig.goto(`${competitionPath}/score`)
      await expect(rig.getByText("You can't enter scores for this competition")).toBeVisible()
    })
  })

  await test.step('the organiser sees her values on the pilot list', async () => {
    await page.goto(`${competitionPath}/score`)
    await page.getByRole('link', { name: /^Round 1 · .* 1 of 2 not recorded$/ }).click()
    const group = page.getByRole('navigation', { name: 'Group 1' })
    await expect(group.getByRole('link', { name: /Tama/ })).toContainText('Flight 1: flight time 8:32')
    await expect(group.getByRole('link', { name: /Pete/ })).toContainText('Not recorded')
  })

  await test.step('the standings show her result, and no result is not zero', async () => {
    await page.getByRole('link', { name: 'Results' }).click()
    const rows = page.getByRole('table', { name: 'Standings' }).getByRole('row')
    const tama = rows.filter({ hasText: 'Tama' })
    await expect(tama.getByRole('cell').first()).toHaveText('1')
    await expect(tama.getByRole('cell', { name: '1000', exact: true })).toBeVisible()
    await expect(rows.filter({ hasText: 'Pete' })).toContainText('No result yet')
  })
})

/**
 * Runs `act` on a second phone signed in as `persona`: its own browser
 * context, so its sign-in is its own, and always closed. Playwright traces it
 * alongside the test's own page.
 */
async function onAnotherPhone(
  browser: Browser,
  testInfo: TestInfo,
  persona: Persona,
  act: (page: Page) => Promise<void>,
): Promise<void> {
  const context = await browser.newContext({ ...testInfo.project.use })
  try {
    const page = await context.newPage()
    await signIn(page, persona)
    await act(page)
  } finally {
    await context.close()
  }
}
