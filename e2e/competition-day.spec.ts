// A competition day against the real engine (e2e-against-the-real-engine.md
// WI-4): an organiser sets up and draws a competition, a competitor scores a
// flight and sees the engine's result, someone not entered is kept out, and
// the standings show the result.

import { expect, test } from './fixtures'
import { openNav, saveAndWait } from './helpers'
import { onAnotherPhone, signIn } from './personas'

test('an organiser sets up and draws, a competitor scores a flight, and the standings show it', async ({
  page,
  browser,
}, testInfo) => {
  // Each project makes its own competition in the run's one database.
  const name = `E2E open (${testInfo.project.name} ${testInfo.repeatEachIndex})`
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
    // The capture policy is a setting, on Prepare · Details & settings.
    await page.getByRole('link', { name: 'Details & settings' }).click()
    await page.getByRole('radio', { name: 'Only competitors in this competition' }).check()
    // Wait for the save to reach the engine before reloading: the reload reads
    // the policy back, and a reload racing the in-flight command is flaky.
    await saveAndWait(page)
    // Read back from the engine, not from the radio just clicked.
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Only competitors in this competition' })).toBeChecked()
    // Pete is an organiser who also competes, so the competition page offers
    // him his own entries (competitor-shell.md WI-5).
    await expect(
      page.getByRole('navigation', { name: 'Competition areas' }).getByRole('link', { name: 'Enter my scores' }),
    ).toHaveAttribute('href', `${competitionPath}/enter`)
  })

  await test.step('the organiser draws one round and accepts it', async () => {
    // Draw is a sidebar section now, not a link off the settings page. On a
    // phone the sidebar is behind the burger; the Director bar has no Draw.
    await (await openNav(page, testInfo)).getByRole('link', { name: 'Draw' }).click()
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

  await test.step('the organiser, who competes, takes the competitor’s route on a phone only', async () => {
    // `/competitions` is the list whatever the landing would choose. Other
    // journeys enter Pete today too, so this card may be on a later page.
    await page.goto('/competitions')
    await expect(page.getByRole('heading', { level: 1, name: 'Competitions' })).toBeVisible()
    await expect(page.getByText(/Loading competitions|Finding your competitions/)).toHaveCount(0, { timeout: 15_000 })
    const card = page.getByRole('article', { name })
    const next = page.getByRole('button', { name: 'Next page' })
    while (!(await card.isVisible()) && (await next.isVisible()) && (await next.isEnabled())) await next.click()
    await expect(card).toBeVisible()
    await expect(card.getByRole('link', { name: 'Enter', exact: true })).toHaveCount(
      testInfo.project.name === 'phone' ? 1 : 0,
    )
    await page.goto(`${competitionPath}/enter`)
    await expect(page.getByRole('heading', { name: 'Your entries' })).toBeVisible()
    const enterMine = page.getByRole('link', { name: 'Enter my scores' })
    if (testInfo.project.name === 'phone') {
      await expect(enterMine).toBeHidden()
      // The organiser's pages stay: the burger, and the bar's Results.
      await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
      await expect(
        page.getByRole('navigation', { name: 'Competition' }).getByRole('link', { name: 'Results', exact: true }),
      ).toBeVisible()
    } else {
      await expect(enterMine).toBeVisible()
    }
    await page.goto(`${competitionPath}/organise/field`)
  })

  await test.step('a competitor’s landing opens her own entries, from the engine’s statuses', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      // The landing goes to today's own-first competition: her entries, or the
      // competitions list — defaulted to My competitions — when she is entered
      // in more than one today (competitor-refinements.md WI-2). Tests run in
      // parallel and each makes a competition today, so either can be what she
      // sees: take whichever it is, and in the list find this test's card.
      const landed = tama.getByRole('heading', { name: /Your entries|^Competitions$/ })
      await expect(landed).toBeVisible({ timeout: 15_000 })
      if ((await landed.textContent()) === 'Competitions') {
        await expect(tama.getByRole('switch', { name: 'Show all competitions' })).not.toBeChecked()
        // The list pages at ten, and the other journeys enter Tama in many
        // competitions today, so this test's card may be on a later page:
        // click it when it is on the first, and go straight to the
        // competition below either way (kanban/tech-debt.md, "e2e
        // competition-day: landing card").
        const card = tama.getByRole('article', { name })
        if (await card.isVisible()) await card.getByRole('link', { name: 'Enter', exact: true }).click()
      }

      // Pin the status assertion to this project's competition, then read the
      // engine's verdict for Tama's round 1 there.
      await tama.goto(`${competitionPath}/enter`)
      await expect(tama.getByRole('heading', { name: 'Your entries' })).toBeVisible()
      // The competitor's bottom tabs replace the side menu on a phone (WI-4);
      // Results opens the standings, and My draw opens her draw.
      const tabs = tama.getByRole('navigation', { name: 'Competition' })
      await expect(tabs.getByRole('link', { name: 'Enter', exact: true })).toBeVisible()
      await expect(tabs.getByRole('link', { name: 'My draw' })).toHaveAttribute('href', `${competitionPath}/my-draw`)
      await expect(tabs.getByRole('link', { name: 'Results', exact: true })).toHaveAttribute(
        'href',
        `${competitionPath}/results`,
      )
      const pending = tama.getByRole('navigation', { name: 'Not recorded yet' })
      const round1 = pending.getByRole('link', { name: /Round 1/ })
      await expect(round1).toContainText('Not recorded')
      await expect(round1).toHaveAttribute('href', `${competitionPath}/enter/0/1/1`)
    })
  })

  await test.step('a competitor scores her own flight on her phone and sees the engine’s result', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await tama.goto(`${competitionPath}/score`)
      await tama.getByRole('link', { name: /^Round 1 - .* 2 of 2 not recorded$/ }).click()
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
      const result = tama.getByRole('region', { name: 'Results' })
      // The flight time as a stopwatch reads it, with the engine's raw points
      // beside it (entry-card-results-table.md WI-2, WI-3).
      const flightTime = result.getByRole('row', { name: /Flight time/ })
      await expect(flightTime).toContainText('8:32')
      await expect(flightTime).toContainText('512')
    })
  })

  await test.step('a competitor sees her own draw and standing, centred on her', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await tama.goto(`${competitionPath}/my-draw`)
      await expect(tama.getByRole('heading', { name: 'My draw' })).toBeVisible()
      const row = tama.getByRole('article', { name: /Round 1/ })
      await expect(row).toContainText('Group 1')
      // The engine's meeting count: she and Pete share the one group.
      await expect(row).toContainText('Pete (meets once)')
      await expect(row).toContainText('No result yet.')

      await tama.goto(`${competitionPath}/results`)
      await expect(tama.getByRole('heading', { name: 'Standings' })).toBeVisible()
      // Her own row is marked (C6); the engine puts her first with 1000.
      await expect(tama.getByRole('link', { name: 'Tama (you)' })).toBeVisible()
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
    await page.getByRole('link', { name: /^Round 1 - .* 1 of 2 not recorded$/ }).click()
    const group = page.getByRole('navigation', { name: 'Group 1' })
    await expect(group.getByRole('link', { name: /Tama/ })).toContainText('Flight 1: flight time 8:32')
    await expect(group.getByRole('link', { name: /Pete/ })).toContainText('Not recorded')
  })

  await test.step('the standings show her result, and no result is not zero', async () => {
    // On a phone the organiser's bottom bar (the competitor bar) has Results.
    const results =
      testInfo.project.name === 'phone'
        ? page.getByRole('navigation', { name: 'Competition' }).getByRole('link', { name: 'Results', exact: true })
        : page.getByRole('link', { name: 'Results', exact: true }).last()
    await results.click()
    const rows = page.getByRole('table', { name: 'Standings' }).getByRole('row')
    const tama = rows.filter({ hasText: 'Tama' })
    await expect(tama.getByRole('cell').first()).toHaveText('1')
    // The last cell is the overall Score; a round column can also read 1000.
    await expect(tama.getByRole('cell').last()).toHaveText('1000')
    await expect(rows.filter({ hasText: 'Pete' })).toContainText('No result yet')
  })
})
