// The rest of the organiser's day against the real engine
// (e2e-organiser-rulings-and-history.md WI-1 to WI-4): completing a
// task-round and reopening it, penalties against a pilot with the placings the
// engine computes afterwards, the event history of what the journey did, and
// the landing tape and per-round values the organiser chooses. Score cards are
// left for e2e-score-cards.md.

import { type Page } from '@playwright/test'
import { engineAs } from './engine-api'
import { expect, test } from './fixtures'
import { saveAndWait } from './helpers'
import { signIn } from './personas'

/** Enters one flight on a pilot's Score page (the seeded class's fields). */
async function scoreFlight(page: Page, minutes: string, seconds: string) {
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill(minutes)
  await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill(seconds)
  await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('0')
  await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('0')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
}

/** Opens a pilot's page in round 1, group 1 from the Score list. */
async function openPilot(page: Page, competitionPath: string, pilot: string) {
  await page.goto(`${competitionPath}/score`)
  await page.getByRole('link', { name: /^Round 1 - / }).click()
  await page
    .getByRole('navigation', { name: 'Group 1' })
    .getByRole('link', { name: new RegExp(`^${pilot}\\b`) })
    .click()
}

test('the organiser completes a task-round, reopens it, and rules on penalties', async ({ page, drawnCompetition }) => {
  const { path: competitionPath } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete', 'Mere'],
    policy: 'CompetitorsOnly',
  })
  await signIn(page, 'Pete')
  const detail = `${competitionPath}/organise/day/0/1/1`
  const rows = () => page.getByRole('table', { name: 'Standings' }).getByRole('row')
  const actions = () => page.getByRole('region', { name: 'Task-round actions' })

  await test.step('Tama and Pete are scored, and Tama leads', async () => {
    await openPilot(page, competitionPath, 'Tama')
    await scoreFlight(page, '8', '32')
    await openPilot(page, competitionPath, 'Pete')
    await scoreFlight(page, '6', '0')
    await page.goto(`${competitionPath}/results`)
    await expect(rows().nth(1)).toContainText('Tama')
    await expect(rows().nth(2)).toContainText('Pete')
  })

  await test.step('completing the task-round closes it to new pilots', async () => {
    await page.goto(detail)
    await actions().getByRole('button', { name: 'Complete…' }).click()
    await actions().getByRole('button', { name: 'Yes, complete' }).click()
    await expect(page.getByText('Complete', { exact: true }).first()).toBeVisible()
    await expect(actions().getByRole('button', { name: 'Complete…' })).toHaveCount(0)

    await page.goto(`${competitionPath}/score`)
    await page.getByRole('link', { name: /^Round 1 - / }).click()
    await expect(page.getByRole('group', { name: 'Complete' })).toContainText('No new pilots can be entered')
    await page
      .getByRole('navigation', { name: 'Group 1' })
      .getByRole('link', { name: /^Mere\b/ })
      .click()
    // A pilot with no entry cannot be entered in a closed task-round: the
    // form is not offered (structural, law 6).
    await expect(page.getByText("Scores can't be entered here")).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
  })

  await test.step('reopening it offers capture again, and the late pilot is scored', async () => {
    await page.goto(detail)
    await actions()
      .getByRole('button', { name: /^Reopen Round 1/ })
      .click()
    await actions()
      .getByRole('textbox', { name: /Reason/ })
      .fill('Mere was still to fly')
    await actions().getByRole('button', { name: 'Yes, reopen' }).click()
    await expect(actions().getByRole('button', { name: 'Complete…' })).toBeVisible()

    await openPilot(page, competitionPath, 'Mere')
    await scoreFlight(page, '4', '0')
    await page.goto(`${competitionPath}/results`)
    await expect(rows().nth(1)).toContainText('Tama')
    await expect(rows().nth(2)).toContainText('Pete')
    await expect(rows().nth(3)).toContainText('Mere')
  })

  await test.step('a competition penalty from the class is listed with who recorded it', async () => {
    await page.goto(`${competitionPath}/organise/day`)
    await page.getByRole('button', { name: 'Record a penalty…' }).click()
    const panel = page.getByRole('group', { name: 'Record a penalty' })
    await panel.getByRole('combobox', { name: 'Pilot' }).selectOption({ label: 'Mere' })
    const appliesTo = panel.getByRole('combobox', { name: 'Applies to' })
    await expect(appliesTo).toBeVisible()
    await appliesTo.selectOption('Competition')
    // The engine refuses a deduction without a task-round
    // (recordPenalty.deductionRequiresTaskRound), though the form calls the
    // field optional (tech-debt.md).
    await panel.getByRole('combobox', { name: 'Task-round' }).selectOption({ index: 1 })
    await panel.getByRole('button', { name: 'Record penalty' }).click()
    const list = page.getByRole('list', { name: 'Recorded penalties' })
    await expect(list).toContainText('Mere')
    await expect(list).toContainText('(by Pete)')
  })

  await test.step('a conduct ruling against the leader changes the engine’s placings', async () => {
    await page.goto(`${competitionPath}/organise/day`)
    await page.getByRole('button', { name: 'Record a conduct ruling…' }).click()
    const panel = page.getByRole('group', { name: 'Record a conduct ruling' })
    await panel.getByRole('combobox', { name: 'Pilot' }).selectOption({ label: 'Tama' })
    await panel.getByRole('textbox', { name: /points/i }).fill('2000')
    await panel.getByRole('textbox', { name: /Reason/ }).fill('Unsporting conduct at the launch line')
    await panel.getByRole('button', { name: 'Record ruling' }).click()
    await expect(page.getByRole('list', { name: 'Recorded penalties' })).toContainText('Tama')

    await page.goto(`${competitionPath}/results`)
    await expect(rows().nth(1)).toContainText('Pete')
    await expect(rows().nth(2)).toContainText('Mere')
    await expect(rows().nth(3)).toContainText('Tama')
  })

  await test.step('the event history lists what the day did', async () => {
    await page.goto(`${competitionPath}/organise/history`)
    await expect(page.getByRole('heading', { name: 'Event history' })).toBeVisible()
    // The competition's stream, in the order the engine recorded it, each by Pete.
    const events = page.getByRole('group', { name: /, event \d+$/ })
    await expect(events.first()).toContainText('Competition created')
    const titles = await events
      .locator('p')
      .filter({ hasText: /^[A-Z][a-z]+( [a-z]+)*$/ })
      .allInnerTexts()
    const day = titles.filter((t) => /^(Task round completed|Task round reopened|Penalty recorded)$/.test(t))
    expect(day).toEqual(['Task round completed', 'Task round reopened', 'Penalty recorded', 'Penalty recorded'])
    await expect(events.filter({ hasText: 'Task round reopened' })).toContainText('Mere was still to fly')
    await expect(events.filter({ hasText: 'Task round reopened' })).toContainText('By Pete')

    // The conduct ruling can be found by its reason, and is Pete's.
    await page.getByRole('textbox', { name: 'Search' }).fill('Unsporting conduct')
    await expect(events).toHaveCount(1)
    await expect(events).toContainText('discretionary DeductPoints 2000')
    await expect(events).toContainText('By Pete')
    await page.getByRole('textbox', { name: 'Search' }).fill('')
    // Everything here was done by Pete, and the filter keeps all of it.
    await page.getByRole('combobox', { name: 'Done by' }).selectOption({ index: 1 })
    await expect(events.first()).toBeVisible()
    await expect(events.filter({ hasNotText: 'By Pete' })).toHaveCount(0)
  })
})

test('the organiser picks a landing tape, and a capture reads from it', async ({ page, drawnCompetition }) => {
  const { path: competitionPath } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
  })
  await signIn(page, 'Pete')

  await test.step('the tape is chosen on Details & settings', async () => {
    await page.goto(`${competitionPath}/organise`)
    await expect(page.getByText('No tapes picked: landings are plain distances.')).toBeVisible()
    await page.getByRole('combobox', { name: 'Tape' }).selectOption({ label: 'ALES M 10 m tape — 10 marks in m' })
    await saveAndWait(page)
    await expect(page.getByText(/^ALES M 10 m tape on landing distance\./)).toBeVisible()
  })

  await test.step('the pilot’s form offers the tape’s readings, not free distances', async () => {
    await openPilot(page, competitionPath, 'Pete')
    const flight = page.getByRole('group', { name: 'Flight 1' })
    await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill('8')
    await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill('0')
    await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('0')
    await expect(flight.getByRole('textbox', { name: 'Landing distance (m)' })).toHaveCount(0)
    const landing = flight.getByRole('combobox', { name: /Landing distance/ })
    await expect(flight).toContainText('ALES M 10 m tape')
    await landing.selectOption('3')
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
    // The result keeps the instrument the reading was taken on.
    await expect(page.getByRole('region', { name: 'Results' })).toContainText('ALES M 10 m tape')
  })
})

test('the organiser sets a per-round value for a round that has not started', async ({
  page,
  drawnCompetition,
}, testInfo) => {
  // The class is found by what its definition declares: the first with a
  // value left to be chosen per round, more than one allowed value, and a task
  // that uses it (law 4: read, never named). The engine refuses a per-round
  // value for a round whose task does not use it, so round 1 flies that task.
  const engine = engineAs('Pete')
  let found: { hash: string; label: string; other: number; tasks: string[] } | undefined
  for (const summary of await engine.query('/class-definitions', { ActiveOnly: true })) {
    const definition = await engine.query('/class-definition', { ContentHash: summary.contentHash })
    const phase = definition.phases[0]
    if (phase?.rounds?.kind !== 'ChooseFromCatalogue') continue
    for (const param of definition.parameters ?? []) {
      if (param.boundAt !== 'PerRound' || !param.defaultValue || (param.allowedValues ?? []).length < 2) continue
      const other = (param.allowedValues ?? []).findIndex(
        (v) => JSON.stringify(v) !== JSON.stringify(param.defaultValue),
      )
      const using = phase.tasks.find((task) => JSON.stringify(task).includes(`"${param.name}"`))
      const elsewhere = phase.tasks.find((task) => task.code !== using?.code)
      if (other >= 0 && using && elsewhere) {
        found = {
          hash: summary.contentHash,
          label: param.label ?? param.name,
          other,
          tasks: [using.code, elsewhere.code],
        }
        break
      }
    }
    if (found) break
  }
  if (!found) {
    test.skip(true, 'no class in the engine leaves a value to be chosen per round')
    return
  }
  const chosen = found

  // The class asks for a larger group than the seeded people make, so three
  // more are registered for this run (their names carry the run's id).
  const extras = await Promise.all(
    ['Aroha', 'Hemi', 'Wiremu'].map(async (first) => {
      const name = `${first} ${testInfo.testId}`
      await engine.command('/register-person', {
        name,
        contact: { email: `${testInfo.testId}.${first}@example.org` },
        club: null,
      })
      return name
    }),
  )
  const { path: competitionPath } = await drawnCompetition({
    classCode: chosen.hash,
    // Named here: the default name would carry the class's content hash, one
    // unbroken word that widens the phone's navigation drawer past the screen.
    name: `E2E per-round values (${testInfo.project.name} ${testInfo.repeatEachIndex})`,
    pilots: ['Tama', 'Pete', ...extras],
    policy: 'CompetitorsOnly',
    rounds: 2,
    taskRefs: chosen.tasks,
  })
  await signIn(page, 'Pete')
  const group = (round: number) => page.getByRole('group', { name: `Value ${chosen.label}, round ${round}` })

  await test.step('each round shows the class default until one is chosen', async () => {
    await page.goto(`${competitionPath}/organise`)
    await expect(group(1)).toContainText('Using the class default')
    await expect(group(2)).toContainText('Using the class default')
  })

  await test.step('a value chosen for round 1 is kept for round 1 only', async () => {
    await group(1)
      .getByRole('combobox')
      .selectOption({ index: chosen.other + 1 })
    await saveAndWait(page)
    await page.reload()
    await expect(group(1)).toContainText('Set for this round.')
    await expect(group(2)).toContainText('Using the class default')
  })

  await test.step('completing round 1 freezes its value and leaves round 2 open', async () => {
    await page.goto(`${competitionPath}/organise/day/0/1/1`)
    const actions = page.getByRole('region', { name: 'Task-round actions' })
    await actions.getByRole('button', { name: 'Complete…' }).click()
    await actions.getByRole('button', { name: 'Yes, complete' }).click()
    await expect(actions.getByRole('button', { name: 'Complete…' })).toHaveCount(0)

    await page.goto(`${competitionPath}/organise`)
    // Locked, it reads as text, with nothing left to choose.
    await expect(group(1).getByRole('combobox')).toHaveCount(0)
    await expect(group(1)).toContainText('Set for this round.')
    await expect(group(1)).toContainText('This round has started')
    await expect(group(2).getByRole('combobox')).toBeEnabled()
  })
})
