// A reflight from the organiser's order to its result, against the real engine
// (e2e-reflights.md WI-1 to WI-5). What only the engine can show:
// - the reflight group's `kind` comes back on a reload, so the board finds it
//   again (law 7);
// - the reflight entry appears on the competitor's own phone;
// - when the class is silent on which attempt counts, the engine refuses the
//   results until the organiser rules, then follows each ruling. The journey
//   asserts the placings that follow, never a number (law 3).
// The class is the fixture's input only: one whose rulebook leaves the choice
// to the organiser and the smallest reflight group to the CD (law 4).

import type { Locator, Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { onAnotherPhone, signIn } from './personas'

/** Opens `pilot`'s first entry in round 1 from the score list. */
async function openPilot(page: Page, competitionPath: string, pilot: string): Promise<void> {
  await page.goto(`${competitionPath}/score`)
  await page.getByRole('link', { name: /^Round 1 - / }).click()
  await page
    .getByRole('navigation', { name: 'Group 1' })
    .getByRole('link', { name: new RegExp(`^${pilot}\\b`) })
    .click()
}

/** Fills the flight form inside `scope` with a time and a landing, and saves. */
async function record(scope: Page | Locator, minutes: string): Promise<void> {
  const flight = scope.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill(minutes)
  await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill('0')
  await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('0')
  await scope.getByRole('button', { name: 'Save' }).click()
}

/** The page's own "Saved" notice, shown after an Original's save. */
async function expectSaved(page: Page): Promise<void> {
  await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
}

/** Records the pilot's reflight on their page (the page is already on it). */
async function recordReflight(page: Page, minutes: string): Promise<void> {
  const entry = page.getByRole('region', { name: 'Reflight entry: Entitled to re-fly' })
  await expect(entry).toBeVisible()
  // A fresh reflight entry holds no flight, so the form is the closed
  // "Additional flights or metrics" disclosure with "Add a flight" in it
  // (tech-debt.md: "A fresh reflight entry looks recorded").
  await entry.getByRole('button', { name: 'Additional flights or metrics' }).click()
  await entry.getByRole('button', { name: 'Add a flight' }).click()
  await record(entry, minutes)
  // A reflight's save shows no notice of its own: the engine's result for the
  // entry is what says it arrived.
  await expect(entry.getByRole('region', { name: 'Results' })).toContainText(`${minutes}:00`)
}

test('a reflight is granted, shows for the pilot on her phone, and follows the organiser’s rulings', async ({
  page,
  browser,
  drawnCompetition,
  expectRefusal,
}, testInfo) => {
  // Named for the project and the repeat, so repeated runs never share one.
  const { path: competitionPath } = await drawnCompetition({
    classCode: 'F5L',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
    parameters: { minNewGroup: 2 },
    name: `E2E reflights (${testInfo.project.name} ${testInfo.repeatEachIndex})`,
  })
  const standingsRows = () => page.getByRole('table', { name: 'Standings' }).getByRole('row')
  const detail = `${competitionPath}/organise/day/0/1/1`
  const reflights = () => page.getByRole('region', { name: /^Reflights for / })
  const reflightGroup = () => reflights().getByRole('group', { name: /^Reflight group 1 for / })

  await test.step('both fly Round 1, and Tama leads', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await openPilot(tama, competitionPath, 'Tama')
      await record(tama, '7')
      await expectSaved(tama)
    })
    await signIn(page, 'Pete')
    await openPilot(page, competitionPath, 'Pete')
    await record(page, '8')
    await expectSaved(page)
    await page.goto(`${competitionPath}/results`)
    await expect(standingsRows().nth(1)).toContainText('Tama')
    await expect(standingsRows().nth(2)).toContainText('Pete')
  })

  await test.step('the organiser grants a reflight: a group, its spots, then each pilot’s entry', async () => {
    await page.goto(detail)
    await expect(reflights()).toBeVisible()

    await reflights()
      .getByRole('button', { name: /^Add reflight group to / })
      .click()
    const add = reflights().getByRole('group', { name: /^Add a reflight group to / })
    // The class leaves the smallest group to the CD, who set it to two.
    await add.getByRole('checkbox', { name: 'Tama' }).check()
    await add.getByRole('checkbox', { name: 'Pete' }).check()
    await add.getByRole('textbox', { name: 'Reason' }).fill('Launch failure')
    await add.getByRole('button', { name: 'Add group' }).click()
    await expect(reflightGroup()).toContainText('Reflight group 1: Tama, Pete')

    await reflightGroup()
      .getByRole('button', { name: /^Assign spots in reflight group/ })
      .click()
    await reflightGroup().getByRole('textbox', { name: 'Spot for Tama' }).fill('1')
    await reflightGroup().getByRole('textbox', { name: 'Spot for Pete' }).fill('2')
    await reflightGroup().getByRole('button', { name: 'Assign spots', exact: true }).click()
    await expect(reflightGroup().getByRole('textbox', { name: 'Spot for Tama' })).toHaveCount(0)

    for (const pilot of ['Tama', 'Pete']) {
      await reflightGroup()
        .getByRole('button', { name: new RegExp(`^Open reflight entry for ${pilot}`) })
        .click()
      await reflightGroup().getByRole('button', { name: 'Open entry', exact: true }).click()
      await expect(reflightGroup().getByRole('button', { name: 'Open entry', exact: true })).toHaveCount(0)
    }
  })

  await test.step('the reflight group is still on the board after a reload, read from the engine', async () => {
    await page.reload()
    await expect(reflightGroup()).toContainText('Reflight group 1: Tama, Pete')
    // One group: the draw's own group is not marked as a reflight.
    await expect(reflights().getByRole('group', { name: /^Reflight group 2 for / })).toHaveCount(0)
  })

  await test.step('each pilot finds the reflight entry on their own phone and records it', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await openPilot(tama, competitionPath, 'Tama')
      await recordReflight(tama, '8')
    })
    await openPilot(page, competitionPath, 'Pete')
    await recordReflight(page, '7')
  })

  await test.step('the engine holds the results until the organiser rules', async () => {
    expectRefusal('score.reflightRequiresRuling')
    await page.goto(`${competitionPath}/results`)
    await expect(page.getByText('Waiting on a ruling')).toBeVisible()
  })

  const rule = async (pilot: 'Tama' | 'Pete', selection: 'Replacement' | 'Better of') => {
    await page.goto(detail)
    await reflights()
      .getByRole('button', { name: /^Record reflight ruling for / })
      .click()
    const ruling = reflights().getByRole('group', { name: /^Record a reflight ruling for / })
    await ruling.getByRole('combobox', { name: 'Pilot' }).selectOption({ label: pilot })
    await ruling.getByRole('combobox', { name: 'Which score counts' }).selectOption({ label: selection })
    await ruling.getByRole('textbox', { name: 'Reason' }).fill(`${pilot}: ${selection}`)
    await ruling.getByRole('button', { name: 'Record ruling' }).click()
    await expect(ruling).toHaveCount(0)
  }
  const place = async (pilot: string) => {
    await expect(standingsRows()).toHaveCount(3)
    return standingsRows().filter({ hasText: pilot }).getByRole('cell').first()
  }

  await test.step('both reflights replace the first scores, and Pete’s better second flight puts him in front', async () => {
    await rule('Pete', 'Replacement')
    await rule('Tama', 'Replacement')
    await page.goto(`${competitionPath}/results`)
    await expect(await place('Pete')).toHaveText('1')
    await expect(await place('Tama')).toHaveText('2')
  })

  await test.step('the better of Tama’s two scores counting brings her level with Pete at the front', async () => {
    await rule('Tama', 'Better of')
    await page.goto(`${competitionPath}/results`)
    // Pete's better flight is his reflight either way, so the two now tie.
    await expect(await place('Tama')).toHaveText('=1')
    await expect(await place('Pete')).toHaveText('=1')
  })
})
