// Live views follow another person's action without a reload
// (e2e-live-views.md WI-2). Each journey loads the watching page once and then
// never navigates it again: only the app's own polling (law 7) can bring the
// change in. The intervals are the real ones, so each wait is derived from
// them rather than slept: the longest live view polls every 30 s (the
// organiser's task-round detail), the others every 20 s (5 s on a wide
// screen), plus a margin for the engine to answer.

import type { Browser, Page, TestInfo } from '@playwright/test'
import { expect, test } from './fixtures'
import { onAnotherPhone, signIn } from './personas'

const LONGEST_POLL_MS = 30_000
/** How long a watching page gets to show another person's action. */
const FOLLOWS = { timeout: LONGEST_POLL_MS + 10_000 }

/** Fills and saves one flight on a pilot's Score page, with the seeded F5J class's fields. */
async function scoreFlight(page: Page): Promise<void> {
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill('8')
  await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill('32')
  await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('150')
  await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('2')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
}

/** Records `pilot`'s round 1 flight on another phone, as `persona`. */
async function recordFor(
  browser: Browser,
  testInfo: TestInfo,
  persona: 'Pete' | 'Tama',
  competitionPath: string,
  pilot: string,
): Promise<void> {
  await onAnotherPhone(browser, testInfo, persona, async (phone) => {
    await phone.goto(`${competitionPath}/score`)
    await phone.getByRole('link', { name: /^Round 1 - / }).click()
    await phone
      .getByRole('navigation', { name: 'Group 1' })
      .getByRole('link', { name: new RegExp(`^${pilot}\\b`) })
      .click()
    await scoreFlight(phone)
  })
}

// Each journey waits out a poll of up to 30 s, beyond the 90 s default once
// two phones and the setup are added.
test.beforeEach(() => {
  test.setTimeout(150_000)
})

test('standings open on one phone follow a flight recorded on another', async ({
  page,
  browser,
  drawnCompetition,
}, testInfo) => {
  const { path: competitionPath } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
  })
  const rows = () => page.getByRole('table', { name: 'Standings' }).getByRole('row')

  await signIn(page, 'Tama')
  await page.goto(`${competitionPath}/results`)
  await expect(page.getByText('No results yet. Standings appear once scores are entered.')).toBeVisible()

  // The page is never reloaded from here: Pete's flight, recorded by Tama on
  // her other phone, has to arrive by the poll.
  await recordFor(browser, testInfo, 'Tama', competitionPath, 'Pete')
  await expect(rows().filter({ hasText: 'Pete' })).toHaveCount(1, FOLLOWS)
  await expect(rows().filter({ hasText: 'Pete' }).getByRole('cell').first()).toHaveText('1')
})

test('the organiser’s task-round detail drops an entry from the chase list when a competitor captures it', async ({
  page,
  browser,
  drawnCompetition,
}, testInfo) => {
  const { path: competitionPath } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
  })
  const stillToRecord = () => page.getByRole('region', { name: 'Still to record' })

  await signIn(page, 'Pete')
  await page.goto(`${competitionPath}/organise/day/0/1/1`)
  await expect(stillToRecord()).toContainText('2 of 2 not recorded.')

  await recordFor(browser, testInfo, 'Tama', competitionPath, 'Tama')
  await expect(stillToRecord()).toContainText('1 of 2 not recorded.', FOLLOWS)
  await expect(stillToRecord().getByRole('listitem')).toHaveText([/^Pete.*Not recorded$/])
})

test('a penalty the organiser records shows on a competitor’s open detailed results', async ({
  page,
  browser,
  drawnCompetition,
}, testInfo) => {
  const { path: competitionPath } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
  })
  await recordFor(browser, testInfo, 'Tama', competitionPath, 'Tama')
  await recordFor(browser, testInfo, 'Tama', competitionPath, 'Pete')

  await signIn(page, 'Tama')
  await page.goto(`${competitionPath}/results/detailed`)
  await expect(page.getByRole('button', { name: /^Incidents for Pete in Round 1/ })).toHaveCount(0)

  await onAnotherPhone(browser, testInfo, 'Pete', async (pete) => {
    await pete.goto(`${competitionPath}/organise/day/0/1/1`)
    const peteEntry = pete.getByRole('region', { name: 'Entry rulings' }).getByRole('group', { name: 'Pete' })
    await peteEntry.getByRole('button', { name: 'Record a penalty on this entry' }).click()
    await peteEntry.getByRole('combobox', { name: 'Penalty' }).selectOption({ label: 'Wrong launch direction' })
    await peteEntry.getByRole('combobox', { name: 'Applies to' }).selectOption('Entry')
    await peteEntry.getByRole('button', { name: 'Record penalty' }).click()
    await expect(peteEntry.getByRole('status')).toContainText('Recorded:')
  })

  // No reload on Tama's page: the poll has to bring the penalty in.
  const incidents = page.getByRole('button', { name: /^Incidents for Pete in Round 1/ })
  await expect(incidents).toBeVisible(FOLLOWS)
  await incidents.click()
  await expect(page.getByRole('dialog')).toContainText('Wrong launch direction')
})
