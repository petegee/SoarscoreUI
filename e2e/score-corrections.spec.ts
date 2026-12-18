// Correcting a recorded value against the real engine
// (e2e-score-corrections.md WI-1). The engine keeps the original beside the
// correction and re-derives results from it; the fake can only imitate that.
// Capture is open to competitors, so Tama times Pete as well as herself.

import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { onAnotherPhone, signIn } from './personas'

/** Opens `pilot`'s entry in round 1, group 1 from the score list. */
async function openEntry(page: Page, competitionPath: string, pilot: string): Promise<void> {
  await page.goto(`${competitionPath}/score`)
  await page.getByRole('link', { name: /^Round 1 - / }).click()
  await page
    .getByRole('navigation', { name: 'Group 1' })
    .getByRole('link', { name: new RegExp(`^${pilot}\\b`) })
    .click()
}

async function record(page: Page, minutes: string, seconds: string): Promise<void> {
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill(minutes)
  await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill(seconds)
  await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('0')
  await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('0')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
}

async function correct(page: Page, minutes: string, seconds: string, why: string): Promise<void> {
  await page.getByRole('button', { name: 'Correct a recorded value…' }).click()
  const form = page.locator('form').filter({ has: page.getByRole('heading', { name: 'Correct a recorded value' }) })
  await form.getByRole('textbox', { name: /min/ }).fill(minutes)
  await form.getByRole('textbox', { name: /sec/ }).fill(seconds)
  await form.getByRole('textbox', { name: 'Why' }).fill(why)
  await form.getByRole('button', { name: 'Correct it' }).click()
  await expect(page.getByRole('status', { name: 'Corrected' })).toBeVisible()
}

test('a scorer corrects values with a reason, the original is kept, and the standings follow', async ({
  page,
  browser,
  drawnCompetition,
}, testInfo) => {
  const { path: competitionPath } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
  })
  const standingsRows = () => page.getByRole('table', { name: 'Standings' }).getByRole('row')

  await test.step('Tama records her own flight and Pete’s, and Tama leads', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await openEntry(tama, competitionPath, 'Tama')
      await record(tama, '8', '0')
      await openEntry(tama, competitionPath, 'Pete')
      await record(tama, '6', '0')
    })
    await signIn(page, 'Pete')
    await page.goto(`${competitionPath}/results`)
    await expect(standingsRows().nth(1)).toContainText('Tama')
    await expect(standingsRows().nth(2)).toContainText('Pete')
  })

  await test.step('Tama corrects her own time; the original stays and Pete now leads', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await openEntry(tama, competitionPath, 'Tama')
      await correct(tama, '4', '0', 'Stopwatch started late')
      const result = tama.getByRole('region', { name: 'Results' })
      await expect(
        result
          .getByRole('row', { name: /Flight time/ })
          .locator('td')
          .nth(0),
      ).toContainText('4:00')
      await expect(result).toContainText('was 8:00')
      await expect(result).toContainText('Stopwatch started late by Tama')
    })
    await page.goto(`${competitionPath}/results`)
    await expect(standingsRows().nth(1)).toContainText('Pete')
    await expect(standingsRows().nth(2)).toContainText('Tama')
  })

  await test.step('Tama corrects Pete’s time; Pete sees it on his own phone and Tama leads again', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await openEntry(tama, competitionPath, 'Pete')
      await correct(tama, '3', '0', 'Misread the watch')
    })
    await onAnotherPhone(browser, testInfo, 'Pete', async (pete) => {
      await openEntry(pete, competitionPath, 'Pete')
      const result = pete.getByRole('region', { name: 'Results' })
      await expect(
        result
          .getByRole('row', { name: /Flight time/ })
          .locator('td')
          .nth(0),
      ).toContainText('3:00')
      await expect(result).toContainText('was 6:00')
      await expect(result).toContainText('Misread the watch by Tama')
    })
    // Tama's 4:00 beats Pete's corrected 3:00 only if the engine re-derived it.
    await page.goto(`${competitionPath}/results`)
    await expect(standingsRows().nth(1)).toContainText('Tama')
    await expect(standingsRows().nth(2)).toContainText('Pete')
  })
})
