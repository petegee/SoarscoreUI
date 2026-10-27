// The organiser's day against the real engine (organiser-day-board.md
// WI-8): a competitor's capture leaves the day board's chase list, an entry
// penalty and an annulled entry change what the engine computes, and a
// task-round is annulled and reopened. These depend on the engine's own
// scoring and on one person's capture showing for another, which the fake
// engine can only imitate.
//
// Tie-break outcomes are left to Vitest (src/results/results.test.tsx): the
// seeded F5J states no tie-break for its first phase, so level pilots share
// a place and nothing waits to be settled, and the classes whose ties do wait
// would need a whole contest flown to a dead heat.

import { expect, test, type Page } from '@playwright/test'
import { onAnotherPhone, signIn } from './personas'

/** Fills and saves one flight on a pilot's Score page, with the seeded F5J class's fields. */
async function scoreFlight(page: Page) {
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill('8')
  await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill('32')
  await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('150')
  await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('2')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
}

test('the organiser chases scores and rules on them from the day board', async ({ page, browser }, testInfo) => {
  const name = `E2E day (${testInfo.project.name})`
  let competitionPath = ''

  await test.step('the organiser sets up, enters two competitors and accepts a one-round draw', async () => {
    await signIn(page, 'Pete')
    await page.goto('/organise/new-competition')
    await page.getByRole('textbox', { name: 'Name' }).fill(name)
    await page.getByRole('textbox', { name: 'Location' }).fill('Taupō')
    await page.getByRole('combobox', { name: /^Class/ }).click()
    await page.getByRole('option', { name: 'F5J · RC Electric Powered Thermal Duration Gliders', exact: true }).click()
    await page.getByRole('button', { name: 'Create' }).click()
    await expect(page).toHaveURL(/\/competitions\/[^/]+\/organise$/)
    competitionPath = new URL(page.url()).pathname.replace(/\/organise$/, '')

    const competitors = page.getByRole('list', { name: 'Competitors' })
    for (const person of ['Tama', 'Pete']) {
      await page.getByRole('textbox', { name: 'Enter someone' }).fill(person)
      await page.getByRole('button', { name: 'Search' }).click()
      await page.getByRole('button', { name: `Enter ${person}` }).click()
      await expect(competitors.getByRole('listitem', { name: person })).toBeVisible()
    }
    await page.getByRole('radio', { name: 'Only competitors in this competition' }).check()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Only competitors in this competition' })).toBeChecked()

    await page.getByRole('link', { name: 'Make the draw' }).click()
    await page.getByRole('textbox', { name: 'Rounds' }).fill('1')
    await page.getByRole('button', { name: 'Draw' }).click()
    await expect(page.getByRole('list', { name: 'Round 1, group 1' }).getByRole('listitem')).toHaveCount(2)
    await page.getByRole('button', { name: 'Accept…' }).click()
    await page.getByRole('group', { name: 'Accept this draw?' }).getByRole('button', { name: 'Yes, accept' }).click()
    await expect(page.getByText('Accepted', { exact: true })).toBeVisible()
  })

  const round1 = () => page.getByRole('group', { name: /^Round 1 · / })
  const waitingOn = () => round1().getByRole('list', { name: 'Waiting on' })

  await test.step('the day board waits on both pilots', async () => {
    await page.goto(`${competitionPath}/organise`)
    await page.getByRole('navigation', { name: 'Organise' }).getByRole('link', { name: 'Day board' }).click()
    await expect(round1()).toContainText('2 of 2 not recorded.')
    await expect(waitingOn().getByRole('listitem')).toHaveText([/^Tama.*Not recorded$/, /^Pete.*Not recorded$/])
  })

  await test.step('a competitor’s capture on her phone leaves the chase list', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await tama.goto(`${competitionPath}/score`)
      await tama.getByRole('link', { name: /^Round 1 · / }).click()
      await tama.getByRole('navigation', { name: 'Group 1' }).getByRole('link', { name: /Tama/ }).click()
      await scoreFlight(tama)
    })
    await page.reload()
    await expect(round1()).toContainText('1 of 2 not recorded.')
    await expect(waitingOn().getByRole('listitem')).toHaveText([/^Pete.*Not recorded$/])
  })

  await test.step('the organiser scores his own flight from the board, and both stand level', async () => {
    await waitingOn().getByRole('link', { name: 'Pete' }).click()
    await scoreFlight(page)
    await page.goto(`${competitionPath}/organise/day`)
    await expect(round1()).toContainText('Every pilot drawn here has an entry, and no flight is waiting for a value.')
    await page.goto(`${competitionPath}/results`)
    const rows = page.getByRole('table', { name: 'Standings' }).getByRole('row')
    await expect(rows.filter({ hasText: 'Tama' }).getByRole('cell', { name: '1000', exact: true })).toBeVisible()
    await expect(rows.filter({ hasText: 'Pete' }).getByRole('cell', { name: '1000', exact: true })).toBeVisible()
  })

  await test.step('an entry penalty changes the engine’s score', async () => {
    await page.goto(`${competitionPath}/score`)
    await page.getByRole('link', { name: /^Round 1 · / }).click()
    await page.getByRole('navigation', { name: 'Group 1' }).getByRole('link', { name: /Pete/ }).click()
    const rulings = page.getByRole('region', { name: 'Rulings' })
    await rulings.getByRole('button', { name: 'Record a penalty on this entry' }).click()
    await rulings.getByRole('combobox', { name: 'Penalty' }).selectOption({ label: 'Wrong launch direction' })
    await rulings.getByRole('combobox', { name: 'Applies to' }).selectOption('Entry')
    await rulings.getByRole('button', { name: 'Record penalty' }).click()
    await expect(rulings.getByRole('button', { name: 'Record penalty' })).toBeHidden()

    await page.goto(`${competitionPath}/results`)
    const rows = page.getByRole('table', { name: 'Standings' }).getByRole('row')
    // Level before, the penalty now puts him behind her. What it costs is
    // the engine's sum (law 3), so the test asserts the placing, not a number.
    await expect(rows.filter({ hasText: 'Pete' }).getByRole('cell').first()).toHaveText('2')
    await expect(rows.filter({ hasText: 'Pete' }).getByRole('cell', { name: '1000', exact: true })).toBeHidden()
    await expect(rows.filter({ hasText: 'Tama' }).getByRole('cell').first()).toHaveText('1')
  })

  await test.step('annulling an entry changes the standings', async () => {
    await page.goto(`${competitionPath}/score`)
    await page.getByRole('link', { name: /^Round 1 · / }).click()
    await page.getByRole('navigation', { name: 'Group 1' }).getByRole('link', { name: /Tama/ }).click()
    const rulings = page.getByRole('region', { name: 'Rulings' })
    await rulings.getByRole('button', { name: 'Annul this entry' }).click()
    await rulings.getByRole('textbox', { name: /Reason/ }).fill('Flew in the wrong group')
    await rulings.getByRole('button', { name: 'Yes, annul' }).click()
    await expect(rulings.getByRole('group', { name: 'Entry annulled' })).toContainText('Flew in the wrong group')

    await page.goto(`${competitionPath}/results`)
    const rows = page.getByRole('table', { name: 'Standings' }).getByRole('row')
    await expect(rows.filter({ hasText: 'Tama' })).toContainText('No result yet')
    await expect(rows.filter({ hasText: 'Pete' }).getByRole('cell').first()).toHaveText('1')
  })

  await test.step('the organiser annuls the task-round, then reopens it', async () => {
    await page.goto(`${competitionPath}/organise/day`)
    await round1()
      .getByRole('button', { name: /^Annul Round 1/ })
      .click()
    await round1()
      .getByRole('textbox', { name: /Reason/ })
      .fill('Wind over the limit')
    await round1().getByRole('button', { name: 'Yes, annul' }).click()
    await expect(round1().getByText('Annulled', { exact: true })).toBeVisible()
    // Annulled, the board waits on Tama again: her only entry is annulled.
    await expect(waitingOn().getByRole('listitem')).toHaveText([/^Tama.*Not recorded$/])

    await round1()
      .getByRole('button', { name: /^Reopen Round 1/ })
      .click()
    await round1()
      .getByRole('textbox', { name: /Reason/ })
      .fill('Annulled in error')
    await round1().getByRole('button', { name: 'Yes, reopen' }).click()
    await expect(round1().getByText('Drawn', { exact: true })).toBeVisible()
  })
})
