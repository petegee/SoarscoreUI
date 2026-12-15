// The organiser's day against the real engine through the director frame
// (director-shell-run-the-day.md WI-13): the sidebar opens Run the day, a
// competitor's capture leaves the task-round detail's chase list, an entry
// penalty and an annulled entry change the engine computes, a task-round is
// annulled and reopened, and Finalise lands on Close. These depend on the
// engine's own scoring and on one person's capture showing for another, which
// the fake engine can only imitate.
//
// Tie-break outcomes are settled in Vitest (src/organise/close.test.tsx) and
// in the re-finalise journey below. The F5J class used here states no tie-break
// on phase 0, so the journey uses RES, whose phase 0 states a ruling; the
// engine records an outcome even with no pending tie.

import { expect, test, type Page } from '@playwright/test'
import type { QueryResult } from '../src/api/client'
import { ENGINE_PORT } from './engine.mjs'
import { onAnotherPhone, signIn, tokenFor } from './personas'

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

/**
 * The director screens have no sideways page scroll (the persona-viewport
 * floor: designed at about 1280 px, still usable at 375 px).
 */
async function expectNoSidewaysScroll(page: Page) {
  const scrolls = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(scrolls, 'the page should not scroll sideways').toBe(false)
}

test('the organiser runs the day from the director frame and closes it', async ({ page, browser }, testInfo) => {
  const name = `E2E day (${testInfo.project.name})`
  let competitionPath = ''

  await test.step('the organiser sets up, enters two competitors and accepts a four-round draw', async () => {
    await signIn(page, 'Pete')
    await page.goto('/organise/new-competition')
    await page.getByRole('textbox', { name: 'Name' }).fill(name)
    await page.getByRole('textbox', { name: 'Location' }).fill('Taupō')
    await page.getByRole('combobox', { name: /^Class/ }).click()
    await page.getByRole('option', { name: 'F5J · RC Electric Powered Thermal Duration Gliders', exact: true }).click()
    await page.getByRole('button', { name: 'Create' }).click()
    await expect(page).toHaveURL(/\/competitions\/[^/]+\/organise$/)
    competitionPath = new URL(page.url()).pathname.replace(/\/organise$/, '')

    // Entering the field lives on Prepare · Field.
    await page.getByRole('link', { name: 'Field' }).click()
    await expect(page).toHaveURL(/\/organise\/field$/)
    const competitors = page.getByRole('table', { name: 'Competitors' })
    for (const person of ['Tama', 'Pete']) {
      await page.getByRole('textbox', { name: 'Enter someone' }).fill(person)
      await page.getByRole('button', { name: 'Search' }).click()
      await page.getByRole('button', { name: `Enter ${person}` }).click()
      await expect(competitors.getByRole('cell', { name: person, exact: true })).toBeVisible()
    }
    // The persona-viewport rule: the field table never scrolls the page sideways.
    await expectNoSidewaysScroll(page)

    // Teams & protection groups is its own Prepare page.
    await page.getByRole('link', { name: 'Teams & protection groups' }).click()
    await expect(page).toHaveURL(/\/organise\/teams$/)
    await expect(page.getByRole('heading', { name: 'Scoring teams' })).toBeVisible()
    await expectNoSidewaysScroll(page)

    // The capture policy is a setting, on Prepare · Details & settings.
    await page.getByRole('link', { name: 'Details & settings' }).click()
    await expectNoSidewaysScroll(page)
    await page.getByRole('radio', { name: 'Only competitors in this competition' }).check()
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Saved.')).toBeVisible()
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Only competitors in this competition' })).toBeChecked()

    // Draw is a sidebar section now, not a link off the settings page. On a
    // phone the sidebar is behind the burger; the Director bar has no Draw.
    if (testInfo.project.name === 'phone') {
      await page.getByRole('button', { name: 'Open navigation' }).click()
    }
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Draw' }).click()
    await expect(page).toHaveURL(new RegExp(`${competitionPath.replace(/[/.]/g, '\\$&')}/organise/draw$`))
    await page.getByRole('textbox', { name: 'Rounds' }).fill('4')
    await page.getByRole('button', { name: 'Draw' }).click()
    await expect(page.getByRole('list', { name: 'Round 1, group 1' }).getByRole('listitem')).toHaveCount(2)
    // The wide Draw: the decision rail and the evidence, both reachable.
    await expectNoSidewaysScroll(page)
    await page.getByRole('button', { name: 'Accept…' }).click()
    await page.getByRole('group', { name: 'Accept this draw?' }).getByRole('button', { name: 'Yes, accept' }).click()
    await expect(page.getByText('Accepted', { exact: true })).toBeVisible()
  })

  const detail = () => `${competitionPath}/organise/day/0/1/1`
  const stillToRecord = () => page.getByRole('region', { name: 'Still to record' })

  await test.step('the director sidebar opens Run the day, and the master opens the task-round detail', async () => {
    // On a phone the sidebar is behind the burger.
    if (testInfo.project.name === 'phone') await page.getByRole('button', { name: 'Open navigation' }).click()
    const runDay = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Run the day' })
    await runDay.click()
    await expect(page).toHaveURL(new RegExp(`${competitionPath.replace(/[/.]/g, '\\$&')}/organise/day$`))

    const master = page.getByRole('navigation', { name: 'Task-rounds' })
    await master.getByRole('link', { name: /^Round 1 - / }).click()
    await expect(page).toHaveURL(new RegExp(`${competitionPath.replace(/[/.]/g, '\\$&')}/organise/day/0/1/1$`))
    await expect(stillToRecord()).toContainText('2 of 2 not recorded.')
    await expect(stillToRecord().getByRole('listitem')).toHaveText([/^Tama.*Not recorded$/, /^Pete.*Not recorded$/])
    await expectNoSidewaysScroll(page)
  })

  await test.step('a competitor’s capture on her phone leaves the chase list', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await tama.goto(`${competitionPath}/score`)
      await tama.getByRole('link', { name: /^Round 1 - / }).click()
      await tama.getByRole('navigation', { name: 'Group 1' }).getByRole('link', { name: /Tama/ }).click()
      await scoreFlight(tama)
    })
    await page.goto(detail())
    await expect(stillToRecord()).toContainText('1 of 2 not recorded.')
    await expect(stillToRecord().getByRole('listitem')).toHaveText([/^Pete.*Not recorded$/])
  })

  await test.step('the organiser scores his own flight from the detail, and both stand level', async () => {
    await stillToRecord().getByRole('link', { name: 'Pete' }).click()
    await scoreFlight(page)
    await page.goto(detail())
    await expect(stillToRecord()).toContainText(
      'Every pilot drawn here has an entry, and no flight is waiting for a value.',
    )
    await page.goto(`${competitionPath}/results`)
    const rows = page.getByRole('table', { name: 'Standings' }).getByRole('row')
    // The last cell is the overall Score; a round column can also read 1000.
    await expect(rows.filter({ hasText: 'Tama' }).getByRole('cell').last()).toHaveText('1000')
    await expect(rows.filter({ hasText: 'Pete' }).getByRole('cell').last()).toHaveText('1000')
  })

  await test.step('an entry penalty from the detail changes the engine’s score', async () => {
    await page.goto(detail())
    const rulings = page.getByRole('region', { name: 'Entry rulings' })
    const peteEntry = rulings.getByRole('group', { name: 'Pete' })
    await peteEntry.getByRole('button', { name: 'Record a penalty on this entry' }).click()
    await peteEntry.getByRole('combobox', { name: 'Penalty' }).selectOption({ label: 'Wrong launch direction' })
    await peteEntry.getByRole('combobox', { name: 'Applies to' }).selectOption('Entry')
    await peteEntry.getByRole('button', { name: 'Record penalty' }).click()
    await expect(peteEntry.getByRole('status')).toContainText('Recorded:')

    await page.goto(`${competitionPath}/results`)
    const rows = page.getByRole('table', { name: 'Standings' }).getByRole('row')
    // Level before, the penalty now puts him behind her. What it costs is
    // the engine's sum (law 3), so the test asserts the placing, not a number.
    await expect(rows.filter({ hasText: 'Pete' }).getByRole('cell').first()).toHaveText('2')
    await expect(rows.filter({ hasText: 'Tama' }).getByRole('cell').first()).toHaveText('1')
  })

  await test.step('a competitor sees the entry penalty on the detailed results', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await tama.goto(`${competitionPath}/results/detailed`)
      await tama.getByRole('button', { name: /^Incidents for Pete in Round 1/ }).click()
      await expect(tama.getByRole('dialog')).toContainText('Wrong launch direction')
      await expect(tama.getByRole('dialog')).toContainText('Entry scope')
    })
  })

  await test.step('annulling an entry from the detail changes the standings', async () => {
    await page.goto(detail())
    const rulings = page.getByRole('region', { name: 'Entry rulings' })
    const tamaEntry = rulings.getByRole('group', { name: 'Tama' })
    await tamaEntry.getByRole('button', { name: 'Annul this entry' }).click()
    await tamaEntry.getByRole('textbox', { name: /Reason/ }).fill('Flew in the wrong group')
    await tamaEntry.getByRole('button', { name: 'Yes, annul' }).click()
    await expect(tamaEntry.getByRole('group', { name: 'Entry annulled' })).toContainText('Flew in the wrong group')

    await page.goto(`${competitionPath}/results`)
    const rows = page.getByRole('table', { name: 'Standings' }).getByRole('row')
    await expect(rows.filter({ hasText: 'Tama' })).toContainText('No result yet')
    await expect(rows.filter({ hasText: 'Pete' }).getByRole('cell').first()).toHaveText('1')
  })

  await test.step('the organiser annuls the task-round, then reopens it, from the detail', async () => {
    await page.goto(detail())
    const actions = page.getByRole('region', { name: 'Task-round actions' })
    await actions.getByRole('button', { name: /^Annul Round 1/ }).click()
    await actions.getByRole('textbox', { name: /Reason/ }).fill('Wind over the limit')
    await actions.getByRole('button', { name: 'Yes, annul' }).click()
    await expect(page.getByText('Annulled', { exact: true }).first()).toBeVisible()

    await actions.getByRole('button', { name: /^Reopen Round 1/ }).click()
    await actions.getByRole('textbox', { name: /Reason/ }).fill('Annulled in error')
    await actions.getByRole('button', { name: 'Yes, reopen' }).click()
    await expect(page.getByText('Drawn', { exact: true }).first()).toBeVisible()
  })

  await test.step('the organiser finalises on Close', async () => {
    await page.goto(`${competitionPath}/organise/close`)
    await expect(page.getByRole('table', { name: 'Standings' })).toBeVisible()
    await expectNoSidewaysScroll(page)
    await page.getByRole('button', { name: 'Finalise…' }).click()
    await page.getByRole('button', { name: 'Yes, finalise' }).click()

    // The F5J preliminary needs its rounds marked Complete first: the same
    // dialog offers to complete the still-open ones, then declares.
    const completeAll = page.getByRole('button', { name: 'Complete all rounds' })
    await completeAll.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {})
    if (await completeAll.isVisible().catch(() => false)) await completeAll.click()
    await expect(page.getByText(/^Finalised .* by Pete\.$/)).toBeVisible()

    // Results keeps the read-only finalisation, with no organiser controls.
    await page.goto(`${competitionPath}/results`)
    await expect(page.getByText(/^Finalised .* by Pete\.$/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Finalise…' })).toHaveCount(0)
  })
})

test('a late tie-break outcome lets the organiser declare the results again', async ({ page }, testInfo) => {
  const name = `E2E re-finalise (${testInfo.project.name})`
  await signIn(page, 'Pete')
  await page.goto('/organise/new-competition')
  await page.getByRole('textbox', { name: 'Name' }).fill(name)
  await page.getByRole('textbox', { name: 'Location' }).fill('Taupō')
  await page.getByRole('combobox', { name: /^Class/ }).click()
  await page.getByRole('option', { name: 'F5L · RC Electric Thermal Gliders, RES', exact: true }).click()
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page).toHaveURL(/\/competitions\/[^/]+\/organise$/)
  const competitionPath = new URL(page.url()).pathname.replace(/\/organise$/, '')
  const id = competitionPath.split('/').at(-1) ?? ''

  await page.getByRole('link', { name: 'Field' }).click()
  const competitors = page.getByRole('table', { name: 'Competitors' })
  for (const person of ['Tama', 'Pete']) {
    await page.getByRole('textbox', { name: 'Enter someone' }).fill(person)
    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByRole('button', { name: `Enter ${person}` }).click()
    await expect(competitors.getByRole('cell', { name: person, exact: true })).toBeVisible()
  }

  // RES leaves four setup values to the CD; the draw waits until they are bound.
  await page.getByRole('link', { name: 'Details & settings' }).click()
  await page.getByRole('textbox', { name: 'Group size' }).fill('2')
  await page.getByRole('textbox', { name: 'Fly-off size' }).fill('2')
  await page.getByRole('combobox', { name: 'Carry penalties to fly-off' }).selectOption('no')
  await page.getByRole('textbox', { name: 'Re-flight group minimum' }).fill('2')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Group size' })).toHaveValue('2')

  if (testInfo.project.name === 'phone') await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Draw' }).click()
  await page.getByRole('textbox', { name: 'Rounds' }).fill('4')
  await page.getByRole('button', { name: 'Draw' }).click()
  await page.getByRole('button', { name: 'Accept…' }).click()
  await page.getByRole('group', { name: 'Accept this draw?' }).getByRole('button', { name: 'Yes, accept' }).click()
  await expect(page.getByText('Accepted', { exact: true })).toBeVisible()

  await test.step('one flight is scored, so there is a result to declare', async () => {
    await page.goto(`${competitionPath}/score`)
    await page.getByRole('link', { name: /^Round 1 - / }).click()
    await page.getByRole('navigation', { name: 'Group 1' }).getByRole('link', { name: /Pete/ }).click()
    // RES needs only flight time and landing distance; the other metrics have
    // recorded defaults in the class definition.
    await page.getByRole('textbox', { name: 'Flight time (min)' }).fill('8')
    await page.getByRole('textbox', { name: 'Flight time (sec)' }).fill('32')
    await page.getByRole('textbox', { name: 'Landing distance (m)' }).fill('3')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
  })

  await test.step('the results are declared once', async () => {
    await page.goto(`${competitionPath}/organise/close`)
    await expect(page.getByRole('heading', { name: 'Close' })).toBeVisible()
    await expectNoSidewaysScroll(page)
    await page.getByRole('button', { name: 'Finalise…' }).click()
    await page.getByRole('button', { name: 'Yes, finalise' }).click()
    // RES needs four complete rounds, so the engine refuses and the dialog
    // offers to complete them; wait for that button rather than probing by time.
    const completeAll = page.getByRole('button', { name: 'Complete all rounds' })
    await completeAll.waitFor({ state: 'visible', timeout: 10000 })
    await completeAll.click()
    await expect(page.getByText(/^Finalised .* by Pete\.$/)).toBeVisible()
    // Scoped to the page: the nav's competition button is named "E2E re-finalise …".
    await expect(page.getByRole('main').getByRole('button', { name: /finalise/i })).toHaveCount(0)
  })

  await test.step('a tie-break outcome recorded after the declaration offers Re-finalise', async () => {
    const headers = { Authorization: `Bearer ${await tokenFor('Pete')}`, 'Content-Type': 'application/json' }
    const read = await fetch(`http://localhost:${ENGINE_PORT}/competition?Id=${id}`, { headers })
    const record = (await read.json()) as QueryResult<'/competition'>
    const competitors = record.competition.competitors ?? []
    const outcome = await fetch(`http://localhost:${ENGINE_PORT}/record-tie-break-outcome`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        competitionRef: { value: id },
        phaseOrdinal: 0,
        directive: { $kind: 'undefinedRequiresRuling' },
        placings: competitors.map((competitor, index) => ({
          competitorRef: competitor.id,
          placeInGroup: index + 1,
        })),
        reason: 'Late ruling from the field',
        by: 'Pete',
      }),
    })
    const outcomeBody = await outcome.text()
    expect(outcome.status, outcomeBody).toBe(200)

    await page.reload()
    await expect(page.getByText(/^Finalised .* by Pete\.$/)).toBeVisible()
    await page.getByRole('button', { name: 'Re-finalise…' }).click()
    expect(await page.getByRole('group', { name: 'Re-finalise this competition?' }).isVisible()).toBe(true)
    await page.getByRole('button', { name: 'Yes, re-finalise' }).click()

    await expect(page.getByText(/^Finalised .* by Pete\.$/)).toBeVisible()
    await expectNoSidewaysScroll(page)
    // A new declaration is now the latest, so there is nothing to re-declare.
    await expect(page.getByRole('main').getByRole('button', { name: /finalise/i })).toHaveCount(0)
  })
})
