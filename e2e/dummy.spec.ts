// Filling an Open dummy against the real engine (fill-open-dummy.md WI-5).
// The Contest Director draws three pilots in groups of two with Open dummies,
// then flies the short group's dummy from Run the day: `open-entry` with
// `dummyLabel`, scored by the real engine, which the fake only imitates. What
// the fake can't prove: the engine's own refusal of a second flight of the same
// dummy (`openEntry.dummyAlreadyFlown`), the dummy leaving "Dummies to fly"
// once scored, and the group's "Waiting for the dummy's flight" flag clearing
// (`awaitingDummy`).

import { expect, test, type Page } from '@playwright/test'
import { signIn } from './personas'

/** The persona-viewport floor: no sideways page scroll, at 375 px and at about 1280 px. */
async function expectNoSidewaysScroll(page: Page) {
  const scrolls = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  expect(scrolls, 'the page should not scroll sideways').toBe(false)
}

/** Fills and saves one flight on a capture form, with the seeded F5J class's fields. */
async function scoreFlight(page: Page) {
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill('8')
  await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill('32')
  await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('150')
  await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('2')
  await page.getByRole('button', { name: 'Save' }).click()
}

test('the Contest Director fills an Open dummy, and the engine refuses a second flight of it', async ({
  page,
}, testInfo) => {
  const name = `E2E dummy (${testInfo.project.name} ${testInfo.repeatEachIndex})`
  let competitionPath = ''
  const detail = () => `${competitionPath}/organise/day/0/1/1`
  const dummies = () => page.getByRole('region', { name: 'Dummies to fly' })

  await test.step('three pilots are drawn in groups of two with Open dummies, and the draw is accepted', async () => {
    await signIn(page, 'Pete')
    await page.goto('/organise/new-competition')
    await page.getByRole('textbox', { name: 'Name' }).fill(name)
    await page.getByRole('textbox', { name: 'Location' }).fill('Taupō')
    await page.getByRole('combobox', { name: /^Class/ }).click()
    await page.getByRole('option', { name: 'F5J · RC Electric Powered Thermal Duration Gliders', exact: true }).click()
    await page.getByRole('button', { name: 'Create' }).click()
    await expect(page).toHaveURL(/\/competitions\/[^/]+\/organise$/)
    competitionPath = new URL(page.url()).pathname.replace(/\/organise$/, '')

    await page.getByRole('link', { name: 'Next: Field' }).click()
    const competitors = page.getByRole('table', { name: 'Competitors' })
    for (const person of ['Tama', 'Pete', 'Mere']) {
      await page.getByRole('textbox', { name: 'Enter someone' }).fill(person)
      await page.getByRole('button', { name: 'Search' }).click()
      await page.getByRole('button', { name: `Enter ${person}` }).click()
      await expect(competitors.getByRole('cell', { name: person, exact: true })).toBeVisible()
    }

    await page.goto(`${competitionPath}/organise/draw`)
    await page.getByRole('textbox', { name: 'Rounds' }).fill('1')
    await page.getByRole('textbox', { name: 'Group size' }).fill('2')
    await page.getByRole('combobox', { name: 'Dummies' }).selectOption('Open')
    await page.getByRole('button', { name: 'Draw' }).click()
    await page.getByRole('button', { name: 'Accept…' }).click()
    await page.getByRole('group', { name: 'Accept this draw?' }).getByRole('button', { name: 'Yes, accept' }).click()
    await expect(page.getByText('Accepted', { exact: true })).toBeVisible()
  })

  await test.step('Run the day lists the dummy', async () => {
    await page.goto(detail())
    await expect(dummies().getByRole('listitem')).toHaveCount(1)
    await expect(dummies().getByRole('listitem')).toContainText('Open')
    await expectNoSidewaysScroll(page)
  })

  await test.step('the short group’s pilot flies, and the group then waits for its dummy', async () => {
    // The dummy's group is the one its row names, whatever order the draw put it in.
    const group = (await dummies().getByRole('listitem').textContent())?.match(/Group \d+/)?.[0] ?? ''
    expect(group).not.toBe('')
    await page
      .getByRole('region', { name: 'Still to record' })
      .getByRole('listitem')
      .filter({ hasText: group })
      .getByRole('link')
      .click()
    await scoreFlight(page)
    await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
    await page.goto(detail())
    await expect(page.getByText("Waiting for the dummy's flight")).toBeVisible()
  })

  let dummyUrl = ''
  await test.step('the director names a flyer from outside the group and records the dummy’s flight', async () => {
    await dummies().getByRole('link').click()
    dummyUrl = page.url()
    const who = page.getByRole('combobox', { name: 'Who flew it' })
    // The pilot in the dummy's group can't fly it: only the other two are offered.
    await expect(who.getByRole('option')).toHaveCount(3)
    await who.selectOption({ index: 1 })
    await expect(page.getByRole('group', { name: 'Flight 1' })).toBeVisible()
    await expectNoSidewaysScroll(page)
    await scoreFlight(page)
    await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
  })

  await test.step('the dummy leaves the list once scored, and its group stops waiting', async () => {
    await page.goto(detail())
    await expect(page.getByRole('heading', { name: 'Still to record' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Dummies to fly' })).toHaveCount(0)
    await expect(page.getByText("Waiting for the dummy's flight")).toHaveCount(0)
  })

  await test.step('the engine refuses a second flight of the same dummy, in words', async () => {
    // The slot is still on the draw sheet, so its page still opens.
    await page.goto(dummyUrl)
    await page.getByRole('combobox', { name: 'Who flew it' }).selectOption({ index: 2 })
    await scoreFlight(page)
    await expect(page.getByText(/already been flown/)).toBeVisible()
    await expect(page.getByRole('status', { name: 'Saved' })).toHaveCount(0)
  })
})
