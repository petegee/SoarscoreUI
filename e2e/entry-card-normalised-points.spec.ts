// The entry card shows a value's points from AFTER normalising, with the real
// engine: ALES 200 adds its landing points to the normalised score
// (entry-card-normalised-points.md). The fake can only imitate the
// `normalisedTerms` wire shape, so this runs the class the change is about.

import { expect, test } from '@playwright/test'
import { signIn } from './personas'

test('an ALES landing shows its points after normalising on the entry card', async ({ page }, testInfo) => {
  const name = `E2E ALES (${testInfo.project.name})`
  let competitionPath = ''

  await test.step('the organiser creates an ALES 200 competition', async () => {
    await signIn(page, 'Pete')
    await page.goto('/organise/new-competition')
    await page.getByRole('textbox', { name: 'Name' }).fill(name)
    await page.getByRole('textbox', { name: 'Location' }).fill('Taupō')
    await page.getByRole('combobox', { name: /^Class/ }).click()
    await page.getByRole('option', { name: 'ALES 200 (Altitude Limited Electric Soaring)', exact: true }).click()
    await page.getByRole('button', { name: 'Create' }).click()
    await expect(page).toHaveURL(/\/competitions\/[^/]+\/organise$/)
    competitionPath = new URL(page.url()).pathname.replace(/\/organise$/, '')
  })

  await test.step('the organiser enters two competitors and binds the setup values', async () => {
    await page.getByRole('link', { name: 'Field' }).click()
    const competitors = page.getByRole('table', { name: 'Competitors' })
    for (const person of ['Tama', 'Pete']) {
      await page.getByRole('textbox', { name: 'Enter someone' }).fill(person)
      await page.getByRole('button', { name: 'Search' }).click()
      await page.getByRole('button', { name: `Enter ${person}` }).click()
      await expect(competitors.getByRole('cell', { name: person, exact: true })).toBeVisible()
    }
    // ALES 200 leaves its group size, minimum rounds and re-flight group
    // minimum to the CD, so the draw waits until they are chosen (Class values,
    // on Details & settings).
    await page.getByRole('link', { name: 'Details & settings' }).click()
    await page.getByRole('textbox', { name: 'Group size' }).fill('2')
    await page.getByRole('textbox', { name: 'Minimum rounds' }).fill('1')
    await page.getByRole('textbox', { name: 'Re-flight group minimum' }).fill('2')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Saved.', { exact: true })).toBeVisible()
    // Read the values back from the engine before drawing: the draw page reads
    // them, and a read racing the in-flight command is flaky.
    await page.reload()
    await expect(page.getByRole('textbox', { name: 'Group size' })).toHaveValue('2')
  })

  await test.step('the organiser draws one round and accepts it', async () => {
    if (testInfo.project.name === 'phone') {
      await page.getByRole('button', { name: 'Open navigation' }).click()
    }
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Draw' }).click()
    await page.getByRole('textbox', { name: 'Rounds' }).fill('1')
    // The group size prefills from the bound value; the draw page reads it.
    await expect(page.getByRole('textbox', { name: 'Group size' })).toHaveValue('2')
    await page.getByRole('button', { name: 'Draw' }).click()
    await page.getByRole('button', { name: 'Accept…' }).click()
    await page.getByRole('group', { name: 'Accept this draw?' }).getByRole('button', { name: 'Yes, accept' }).click()
    await expect(page.getByText('Accepted', { exact: true })).toBeVisible()
  })

  await test.step('a 1 m landing shows its 50 points after normalising', async () => {
    await page.goto(`${competitionPath}/score`)
    await page.getByRole('link', { name: /^Round 1 - .* 2 of 2 not recorded$/ }).click()
    await page.getByRole('navigation', { name: 'Group 1' }).getByRole('link', { name: /Tama/ }).click()

    const flight = page.getByRole('group', { name: 'Flight 1' })
    await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill('8')
    await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill('32')
    await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('1')
    await page.getByRole('button', { name: 'Save' }).click()

    await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
    const result = page.getByRole('region', { name: 'Results' })
    // The engine's numbers as it sent them: 512 s flown reads as 8:32 and is
    // 512 raw; ALES 200 awards the 1 m landing's 50 only AFTER normalising, so
    // it sits in the Normalised column and Raw is blank.
    const flightTime = result.getByRole('row', { name: /Flight time/ })
    // The Recorded cell also holds the Correct action; the metric is a row
    // header, so the cells start at the value.
    await expect(flightTime.locator('td').nth(0)).toContainText('8:32')
    await expect(flightTime.locator('td').nth(1)).toHaveText('512')
    const landing = result.getByRole('row', { name: /Landing distance/ })
    await expect(landing.locator('td').nth(1)).toHaveText('—')
    await expect(landing.locator('td').nth(2)).toHaveText('50')
  })
})
