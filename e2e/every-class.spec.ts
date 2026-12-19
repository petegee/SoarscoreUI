// Every class the e2e engine seeds can be drawn, captured and scored
// (e2e-every-class.md WI-1). One test per class, read from the engine's class
// list when the file loads: no class is named here and no per-class input
// table exists (law 4). Each test seeds a small drawn competition with the
// fixture (which binds the CD-chosen values from the class definition), opens
// the first task-round, fills every metric the form shows from the metric's
// declared kind and precision, saves, and finds the pilot on Results.
//
// Asserted: that the form is built, saves, and the engine answers with a
// result row. Never a computed score (law 3).
//
// Phone project only: this is a scorer's job (375 px), and the form is the
// same on the desktop project; a second pass would double the cost of 23
// classes for no new coverage (e2e-every-class.md WI-3).

import type { Locator } from '@playwright/test'
import type { Schema } from '../src/api/client'
import { metricLabel, metricName } from '../src/common/metricDisplay'
import { taskDefinition } from '../src/common/taskRounds'
import { engineAs } from './engine-api'
import { expect, test } from './fixtures'
import { signIn } from './personas'

type Metric = Schema<'MetricDefinition'>
type Task = Schema<'TaskDefinition'>

/**
 * Classes (by content hash, since several share a name) that cannot run through the generic fixture or form, each with the
 * reason. Empty unless a class's engine seed data can't be drawn. A class
 * needing a class-specific branch to fill is a law 4 finding, never an entry
 * here (e2e-every-class.md WI-2).
 */
const SKIPPED: Record<string, string> = {}

const classes = await engineAs('Pete').query('/class-definitions', { ActiveOnly: true })

/** How many places a declared precision keeps. */
function places(precision: number | undefined): number {
  if (!precision || precision >= 1) return 0
  return Math.min(4, Math.max(0, Math.ceil(-Math.log10(precision))))
}

/** A plain number as typed for a metric, to its declared precision: 7, or 7.5 for a tenth. */
function typedNumber(metric: Metric, whole: number): string {
  const decimals = places(metric.precision?.precision)
  return decimals === 0 ? String(whole) : `${whole}.${'5'.padEnd(decimals, '0')}`
}

/**
 * Fills every metric of one flight card, from the metric's declared kind and
 * precision. The card draws a time as minutes plus seconds where it offers a
 * "(min)" box, so the test follows what the card shows rather than naming a
 * metric.
 */
async function fillFlight(flight: Locator, metrics: Metric[]): Promise<void> {
  for (const metric of metrics) {
    if (metric.kind === 'Flag') {
      await flight
        .getByRole('radiogroup', { name: metricLabel(metric) })
        .getByText('Yes', { exact: true })
        .click()
      continue
    }
    const minutes = flight.getByRole('textbox', { name: `${metricName(metric.name)} (min)` })
    if ((await minutes.count()) > 0) {
      await minutes.fill('1')
      await flight.getByRole('textbox', { name: `${metricName(metric.name)} (sec)` }).fill(typedNumber(metric, 7))
    } else {
      await flight.getByRole('textbox', { name: metricLabel(metric), exact: true }).fill(typedNumber(metric, 7))
    }
  }
}

/** The smallest group the class's first phase allows: a literal, else the parameter's default. */
function groupMinimum(definition: Schema<'ClassDefinition'>): number {
  const declared = definition.parameters ?? []
  let most = 0
  for (const task of definition.phases[0]?.tasks ?? []) {
    const min: unknown = task.group?.minPerGroup
    if (typeof min === 'number') most = Math.max(most, min)
    else if (typeof min === 'object' && min !== null && 'param' in min) {
      const fallback = declared.find((p) => p.name === min.param)?.defaultValue
      if (fallback?.kind === 'Number' && fallback.number != null) most = Math.max(most, fallback.number)
    }
  }
  return most
}

/**
 * Tama and Pete, then people registered here, up to the class's group
 * minimum. Registering a person is test-harness setup through the engine's
 * API, as the fixture does for a competition.
 */
async function fieldFor(definition: Schema<'ClassDefinition'>, tag: string): Promise<string[]> {
  const pilots = ['Tama', 'Pete']
  const engine = engineAs('Pete')
  while (pilots.length < groupMinimum(definition)) {
    const name = `Every-class pilot ${tag} ${pilots.length}`
    await engine.command('/register-person', {
      name,
      contact: { email: `every-class-${tag}-${pilots.length}@example.test` },
      club: null,
    })
    pilots.push(name)
  }
  return pilots
}

/** Flights to record: one where the task takes one, else two (several, within any launch limit). */
function flightsFor(task: Task): number {
  if (task.flights.$kind === 'single') return 1
  const limit = typeof task.timing.maxLaunches === 'number' ? task.timing.maxLaunches : 2
  return Math.min(2, limit)
}

for (const summary of classes) {
  const title = `${summary.faiDesignation ? `${summary.faiDesignation} ` : ''}${summary.name} v${summary.version}`
  test(`${title}: one entry is captured and scored`, async ({ page, drawnCompetition, guards }, testInfo) => {
    test.skip(testInfo.project.name !== 'phone', 'a scorer’s job at 375 px; the form is the same on desktop')
    test.skip(summary.contentHash in SKIPPED, SKIPPED[summary.contentHash] ?? '')

    // A field big enough for the class's own group minimum, read from its
    // definition, with Tama and Pete first and registered people to make it up.
    const definition = await engineAs('Pete').query('/class-definition', { ContentHash: summary.contentHash })
    const field = await fieldFor(definition, `${testInfo.workerIndex}-${Date.now()}`)
    const { path: competitionPath, id } = await drawnCompetition({
      classCode: summary.name,
      classContentHash: summary.contentHash,
      pilots: field,
    })

    // What the class asks of the first task-round, read from the competition
    // the engine drew, not from any table here.
    const { competition } = await engineAs('Pete').query('/competition', { Id: id })
    const phase = competition.phases[0]
    const taskRound = phase?.rounds[0]?.taskRounds[0]
    if (!phase || !taskRound) throw new Error('the draw has no task-round')
    const task = taskDefinition(competition, taskRound.taskRef)
    if (!task) throw new Error(`no task "${taskRound.taskRef}" in the adopted rules`)
    const pilot = 'Tama'

    await signIn(page, 'Pete')

    await test.step('the capture form for the first task-round is built from the class', async () => {
      await page.goto(`${competitionPath}/score/${phase.ordinal}/1/${taskRound.ordinal}`)
      await page
        .getByRole('navigation', { name: 'Group 1' })
        .getByRole('link', { name: new RegExp(`^${pilot}\\b`) })
        .click()
      await expect(page.getByRole('group', { name: 'Flight 1' })).toBeVisible()
      // The guards scan a page 700 ms after it loads. Let that scan finish on
      // the still form before pressing choices: axe reads a flag's highlight
      // mid-slide otherwise, and reports a contrast that is not there once it
      // settles.
      await page.waitForTimeout(900)
      await Promise.all([...guards.pending])
    })

    await test.step('every metric is filled and one entry saved', async () => {
      const wanted = flightsFor(task)
      for (let n = 1; n <= wanted; n++) {
        if ((await page.getByRole('group', { name: `Flight ${n}` }).count()) === 0) {
          await page.getByRole('button', { name: 'Add a flight' }).click()
        }
        await fillFlight(page.getByRole('group', { name: `Flight ${n}` }), task.metrics)
      }
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
      await expect(page.getByRole('region', { name: 'Results' })).toBeVisible()
    })

    await test.step('the engine puts the pilot on Results', async () => {
      await page.goto(`${competitionPath}/results`)
      await expect(
        page.getByRole('table', { name: 'Standings' }).getByRole('row', { name: new RegExp(pilot) }),
      ).toBeVisible()
    })
  })
}
