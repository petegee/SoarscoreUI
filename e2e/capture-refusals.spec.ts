// What the engine allows and refuses on capture, and that the UI offers
// capture exactly when the engine would take it (e2e-capture-refusals.md).
// The engine's policy table decides these (CapturePolicyPolicy), and
// src/shell/access.ts only mirrors it, so a drift would hide or offer capture
// wrongly on the field. Each test seeds its own competition (F5J) through the
// fixture, looks at what the screens offer, and sends the refused command
// straight to the engine to check the code it carries (law 6: only the
// structural refusals disable anything).

import type { Page } from '@playwright/test'
import { isApiError } from '../src/api/errors'
import { engineAs } from './engine-api'
import { expect, test } from './fixtures'
import { onAnotherPhone, signIn, type Persona } from './personas'

/** The ids a command needs, for the people entered in a competition. */
async function facts(competitionId: string, names: string[]) {
  const pete = engineAs('Pete')
  const { competition } = await pete.query('/competition', { Id: competitionId })
  const competitorOf: Record<string, string> = {}
  const personOf: Record<string, string> = {}
  for (const name of names) {
    const found = await pete.query('/people', { Name: name })
    const person = found.find((p) => p.name === name)
    if (!person?.id.value) throw new Error(`nobody called ${name}`)
    personOf[name] = person.id.value
    const entry = competition.competitors?.find((c) => c.personRef.value === person.id.value)
    if (!entry?.id.value) throw new Error(`${name} is not entered`)
    competitorOf[name] = entry.id.value
  }
  const round = (ordinal: number) => {
    const phase = competition.phases[0]
    const taskRound = phase?.rounds.find((r) => r.ordinal === ordinal)?.taskRounds[0]
    const group = taskRound?.groups[0]
    if (!group?.id.value) throw new Error(`no drawn group in round ${ordinal}`)
    return group.id.value
  }
  return { competitorOf, personOf, groupIn: round }
}

/** `open-entry` for `name`, in round `ordinal` (one task-round per round, one group), as `as`. */
async function openEntryAs(
  as: Persona,
  competitionId: string,
  ordinal: number,
  name: string,
  known: Awaited<ReturnType<typeof facts>>,
) {
  await engineAs(as).command('/open-entry', {
    competitionRef: { value: competitionId },
    phaseOrdinal: 0,
    roundOrdinal: ordinal,
    taskRoundOrdinal: 1,
    groupRef: { value: known.groupIn(ordinal) },
    competitorRef: { value: known.competitorOf[name] ?? '' },
  })
}

/** The code the engine refuses the call with, or fails the test if it accepts it. */
async function refusedWith(call: Promise<unknown>): Promise<string> {
  try {
    await call
  } catch (error) {
    if (isApiError(error)) return error.code
    throw error
  }
  throw new Error('the engine accepted a call it should have refused')
}

function pilotPath(competitionPath: string, ordinal: number, competitorId: string): string {
  return `${competitionPath}/score/0/${ordinal}/1/${competitorId}`
}

async function fill(page: Page, minutes: string, seconds: string): Promise<void> {
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill(minutes)
  await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill(seconds)
  await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('0')
  await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('0')
}

async function record(page: Page, minutes: string, seconds: string): Promise<void> {
  await fill(page, minutes, seconds)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
}

test('organisers only: Tama is kept out, the organiser is not', async ({
  page,
  browser,
  drawnCompetition,
}, testInfo) => {
  // No policy set: the engine's default is organisers only.
  const { id, path } = await drawnCompetition({ classCode: 'F5J', pilots: ['Tama', 'Pete'] })
  const known = await facts(id, ['Tama', 'Pete'])

  await test.step('the engine refuses Tama with the capture-policy code', async () => {
    expect(await refusedWith(openEntryAs('Tama', id, 1, 'Tama', known))).toBe('auth.capturePolicy.denied')
  })

  await test.step('Tama is shown why, and no form', async () => {
    await signIn(page, 'Tama')
    await page.goto(`${path}/score`)
    await expect(page.getByText("You can't enter scores for this competition")).toBeVisible()
    await expect(page.getByText('Only organisers can enter scores for this competition.')).toBeVisible()
    await page.goto(pilotPath(path, 1, known.competitorOf.Tama ?? ''))
    await expect(page.getByText("You can't enter scores for this competition")).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
  })

  await test.step('the organiser records Tama’s flight', async () => {
    await onAnotherPhone(browser, testInfo, 'Pete', async (pete) => {
      await pete.goto(pilotPath(path, 1, known.competitorOf.Tama ?? ''))
      await record(pete, '8', '0')
    })
  })
})

test('competitors only: a pilot may time another, a person with no entry may not', async ({
  page,
  browser,
  drawnCompetition,
}, testInfo) => {
  const { id, path } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
  })
  const known = await facts(id, ['Tama', 'Pete'])

  await test.step('the engine refuses FieldRig, who holds no entry', async () => {
    expect(await refusedWith(openEntryAs('FieldRig', id, 1, 'Pete', known))).toBe('auth.capturePolicy.denied')
  })

  await test.step('FieldRig is shown why, and no form', async () => {
    await signIn(page, 'FieldRig')
    await page.goto(pilotPath(path, 1, known.competitorOf.Pete ?? ''))
    await expect(page.getByText("You can't enter scores for this competition")).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
  })

  await test.step('Tama is offered Pete’s entry and records it', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await tama.goto(pilotPath(path, 1, known.competitorOf.Pete ?? ''))
      await record(tama, '6', '0')
    })
  })
})

test('own entry only: a pilot is offered only her own entry', async ({ page, browser, drawnCompetition }, testInfo) => {
  const { id, path } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'OwnEntryOnly',
    rounds: 2,
  })
  const known = await facts(id, ['Tama', 'Pete'])

  await test.step('the engine refuses Tama for Pete’s entry with the not-own-entry code', async () => {
    expect(await refusedWith(openEntryAs('Tama', id, 1, 'Pete', known))).toBe('auth.capturePolicy.notOwnEntry')
  })

  await test.step('the screen offers Tama her own entry, and not Pete’s', async () => {
    await signIn(page, 'Tama')
    await page.goto(pilotPath(path, 1, known.competitorOf.Pete ?? ''))
    await expect(page.getByText('In this competition pilots enter only their own scores.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
    await page.getByRole('link', { name: 'Enter your own score' }).click()
    await record(page, '8', '0')
  })

  await test.step('the organiser, who is not Tama, may open Tama’s entry', async () => {
    await openEntryAs('Pete', id, 2, 'Tama', known)
    // Under this policy the organiser is offered Tama's entry on the screen too (its correction control).
    await onAnotherPhone(browser, testInfo, 'Pete', async (organiser) => {
      await organiser.goto(pilotPath(path, 2, known.competitorOf.Tama ?? ''))
      await expect(organiser.getByRole('button', { name: 'Correct a recorded value…' })).toBeVisible()
    })
  })
})

test('allow-list: a listed person may record, an unlisted one may not', async ({
  page,
  browser,
  drawnCompetition,
}, testInfo) => {
  const { id, path } = await drawnCompetition({ classCode: 'F5J', pilots: ['Tama', 'Pete'] })
  const known = await facts(id, ['Tama', 'Pete'])

  await engineAs('Pete').command('/configure-capture-policy', {
    competitionRef: { value: id },
    policy: { mode: 'AllowList', capturers: [{ value: known.personOf.Tama }] },
  })

  await test.step('the engine refuses FieldRig, who is not listed', async () => {
    expect(await refusedWith(openEntryAs('FieldRig', id, 1, 'Pete', known))).toBe('auth.capturePolicy.denied')
  })

  await test.step('FieldRig is shown why, and no form', async () => {
    await signIn(page, 'FieldRig')
    await page.goto(`${path}/score`)
    await expect(page.getByText("You can't enter scores for this competition")).toBeVisible()
    await expect(page.getByText(/the people an organiser has listed/)).toBeVisible()
  })

  await test.step('Tama, listed, records Pete’s flight', async () => {
    await onAnotherPhone(browser, testInfo, 'Tama', async (tama) => {
      await tama.goto(pilotPath(path, 1, known.competitorOf.Pete ?? ''))
      await record(tama, '6', '0')
    })
  })
})

test('a withdrawn pilot can’t be newly entered, and a withdrawn pilot can’t enter scores', async ({
  page,
  drawnCompetition,
}) => {
  const { id, path } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete', 'Mere'],
    policy: 'CompetitorsOnly',
  })
  const known = await facts(id, ['Tama', 'Pete', 'Mere'])
  const withdraw = (name: string) =>
    engineAs('Pete').command('/withdraw-competitor', {
      competitionId: { value: id },
      competitorId: { value: known.competitorOf[name] ?? '' },
    })
  await withdraw('Mere')

  await test.step('the engine refuses a new entry for the withdrawn pilot, even from an organiser', async () => {
    expect(await refusedWith(openEntryAs('Pete', id, 1, 'Mere', known))).toBe('openEntry.competitorWithdrawn')
    expect(await refusedWith(openEntryAs('Tama', id, 1, 'Mere', known))).toBe('openEntry.competitorWithdrawn')
  })

  await test.step('the task-round lists her as withdrawn, with no way in; the others are offered', async () => {
    await signIn(page, 'Tama')
    await page.goto(`${path}/score/0/1/1`)
    const group = page.getByRole('navigation', { name: 'Group 1' })
    await expect(group.getByRole('link', { name: /^Pete\b/ })).toBeVisible()
    await expect(group.getByText('Withdrawn')).toBeVisible()
    await expect(group.getByRole('link', { name: /^Mere\b/ })).toHaveCount(0)
  })

  await test.step('her own page says why there is no form', async () => {
    await page.goto(pilotPath(path, 1, known.competitorOf.Mere ?? ''))
    await expect(page.getByText("Scores can't be entered here")).toBeVisible()
    await expect(page.getByText('This pilot has withdrawn, so no new entry can be opened for them.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
  })

  await test.step('a withdrawn pilot is refused as a scorer, by the engine and by the screen', async () => {
    await withdraw('Tama')
    expect(await refusedWith(openEntryAs('Tama', id, 1, 'Pete', known))).toBe('auth.capturePolicy.denied')
    await page.goto(pilotPath(path, 1, known.competitorOf.Pete ?? ''))
    await expect(page.getByText("You can't enter scores for this competition")).toBeVisible()
    await expect(page.getByText(/You have withdrawn from this competition/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
  })
})

test('a completed task-round takes no new pilot until the organiser reopens it', async ({
  page,
  browser,
  drawnCompetition,
}, testInfo) => {
  const { id, path } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
  })
  const known = await facts(id, ['Tama', 'Pete'])
  const pete = pilotPath(path, 1, known.competitorOf.Pete ?? '')
  await engineAs('Pete').command('/complete-task-round', {
    competitionRef: { value: id },
    phaseOrdinal: 0,
    roundOrdinal: 1,
    taskRoundOrdinal: 1,
  })

  await test.step('the engine refuses a new entry, even from an organiser', async () => {
    expect(await refusedWith(openEntryAs('Pete', id, 1, 'Pete', known))).toBe('openEntry.taskRoundClosed')
    expect(await refusedWith(openEntryAs('Tama', id, 1, 'Pete', known))).toBe('openEntry.taskRoundClosed')
  })

  await test.step('Tama is told it is complete and offered no form', async () => {
    await signIn(page, 'Tama')
    await page.goto(pete)
    await expect(page.getByText("Scores can't be entered here")).toBeVisible()
    await expect(page.getByText(/An organiser must reopen it before this pilot can be entered/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0)
    await page.goto(`${path}/score/0/1/1`)
    await expect(page.getByRole('group', { name: 'Complete' })).toContainText('No new pilots can be entered')
  })

  await test.step('the organiser reopens it from Run the day', async () => {
    await onAnotherPhone(browser, testInfo, 'Pete', async (organiser) => {
      await organiser.goto(`${path}/organise/day/0/1/1`)
      const actions = organiser.getByRole('region', { name: 'Task-round actions' })
      await actions.getByRole('button', { name: /^Reopen Round 1/ }).click()
      await actions.getByRole('textbox', { name: /Reason/ }).fill('Pilot was missed')
      await actions.getByRole('button', { name: 'Yes, reopen' }).click()
      await expect(organiser.getByText('Drawn', { exact: true }).first()).toBeVisible()
    })
  })

  await test.step('Tama is now offered the form and records Pete', async () => {
    await page.goto(pete)
    await record(page, '6', '0')
  })
})

test('capture is offered in any round order: round 2 before round 1', async ({ page, drawnCompetition }) => {
  const { id, path } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
    rounds: 2,
  })
  const known = await facts(id, ['Tama', 'Pete'])
  const standings = () => page.getByRole('table', { name: 'Standings' }).getByRole('row')
  await signIn(page, 'Tama')

  await test.step('round 2 is recorded first, with round 1 untouched', async () => {
    await page.goto(pilotPath(path, 2, known.competitorOf.Tama ?? ''))
    await record(page, '8', '0')
    await page.goto(pilotPath(path, 2, known.competitorOf.Pete ?? ''))
    await record(page, '6', '0')
  })

  await test.step('round 1 is still offered, not recorded, and the standings come from round 2', async () => {
    await page.goto(`${path}/enter`)
    await expect(
      page.getByRole('navigation', { name: 'Not recorded yet' }).getByRole('link', { name: /Round 1/ }),
    ).toContainText('Not recorded')
    await page.goto(`${path}/results`)
    await expect(standings().nth(1)).toContainText('Tama')
    await expect(standings().nth(2)).toContainText('Pete')
  })

  await test.step('round 1 is recorded after, and is accepted', async () => {
    await page.goto(pilotPath(path, 1, known.competitorOf.Pete ?? ''))
    await record(page, '9', '0')
  })
})

test('a screen left open while the policy changes shows the engine’s refusal in a scorer’s words', async ({
  page,
  drawnCompetition,
  expectRefusal,
}) => {
  const { id, path } = await drawnCompetition({
    classCode: 'F5J',
    pilots: ['Tama', 'Pete'],
    policy: 'CompetitorsOnly',
  })
  const known = await facts(id, ['Tama', 'Pete'])
  await signIn(page, 'Tama')
  await page.goto(pilotPath(path, 1, known.competitorOf.Pete ?? ''))
  await fill(page, '6', '0')

  await engineAs('Pete').command('/configure-capture-policy', {
    competitionRef: { value: id },
    policy: { mode: 'OrganisersOnly', capturers: [] },
  })
  expectRefusal('auth.capturePolicy.denied')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(
    page.getByText("You're not admitted to enter scores for this competition. Ask an organiser."),
  ).toBeVisible()
})
