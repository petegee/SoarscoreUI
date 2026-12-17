// The entry card shows a value's points from AFTER normalising, with the real
// engine: ALES 200 adds its landing points to the normalised score
// (entry-card-normalised-points.md). The fake can only imitate the
// `normalisedTerms` wire shape, so this runs the class the change is about.

import { expect, test } from './fixtures'
import { signIn } from './personas'

test('an ALES landing shows its points after normalising on the entry card', async ({ page, drawnCompetition }) => {
  // ALES 200 leaves its group size, minimum rounds and re-flight group minimum
  // to the CD: the fixture binds them from the class definition before the
  // draw (e2e-foundations.md WI-1). Setup through the UI is competition-day's.
  const { path: competitionPath } = await drawnCompetition({ classCode: 'ALES', pilots: ['Tama', 'Pete'] })
  await signIn(page, 'Pete')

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
