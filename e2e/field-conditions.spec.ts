// The phone in the field (e2e-field-conditions.md): what only a real browser
// shows — local storage meeting a reload, a read meeting a dead signal, a save
// that never arrives, and signing out with drafts on the device. Each journey
// seeds its own competition (F5J, Tama and Pete, one round, competitors score:
// the shape competition-day.spec.ts proves).
//
// Three findings shaped these journeys (the story records them in full):
// - "No signal" here means requests that fail, not a browser that reports
//   itself offline: `context.setOffline` fires the browser's offline event, and
//   TanStack Query (networkMode 'online', the default) then pauses reads and
//   mutations instead of failing them — a save pressed offline sends no request
//   at all. A patchy phone connection fails the requests instead, which is what
//   aborting them below does, and what src/common/retry.ts is written for.
// - Cutting the signal before a route's code has loaded fails the lazy import
//   itself, and TanStack Router's lazyRouteComponent reads a failed module
//   fetch as "a newer deployment replaced the URL" and reloads the page — onto
//   Chrome's error page when the signal is still down. The journeys below load
//   each route first, online, so what they cut is the engine reads.
// - A save that fails offline never shows its "Not saved yet" words: the
//   mutation's error state is dispatched only after its onSettled re-reads
//   settle (the retry window), and by then the page has already failed over to
//   LoadFailed. The journey pins that, and that what was typed survives.

import type { BrowserContext } from '@playwright/test'
import { expect, test } from './fixtures'
import { signIn } from './personas'

const FIELD = { classCode: 'F5J', pilots: ['Tama', 'Pete'], policy: 'CompetitorsOnly' as const }

/** The draft keys this app keeps, for reading the device's storage directly. */
const DRAFT_KEYS = `Object.keys(window.localStorage).filter((key) => key.startsWith('soarscore.capture.v1:'))`

/** The signal dies: every request fails, as it does when the phone is out of reach. */
async function cutSignal(context: BrowserContext): Promise<void> {
  await context.route('**/*', (route) => route.abort())
}

/** The signal returns: requests are no longer refused. */
async function restoreSignal(context: BrowserContext): Promise<void> {
  await context.unroute('**/*')
}

// WI-1, WI-2: a draft survives a reload, and signing out says what it discards.
test('a draft survives a reload, and signing out says what it discards', async ({ page, drawnCompetition }) => {
  const competition = await drawnCompetition(FIELD)

  await signIn(page, 'Tama')
  await page.goto(`${competition.path}/enter`)
  await page.getByRole('link', { name: /Round 1/ }).click()

  // Type part of a capture and leave it unsaved.
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill('7')

  // The reload keeps the sign-in (the development token lives in sessionStorage)
  // and the draft with it.
  await page.reload()
  await expect(page.getByRole('link', { name: '← Your entries' })).toBeVisible()
  await expect(page.getByText('Unsaved entry restored')).toBeVisible()
  await expect(flight.getByRole('textbox', { name: 'Flight time (min)' })).toHaveValue('7')

  // Signing out from the person menu says what the device would discard…
  await page.getByRole('button', { name: 'Tama' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByText('Signing out discards 1 unsaved entry on this device.')).toBeVisible()
  await page.getByRole('button', { name: 'Yes, sign out' }).click()

  // …and then clears them: the development sign-in, and nothing left in storage.
  await expect(page.getByLabel('Persona token')).toBeVisible()
  expect(await page.evaluate(DRAFT_KEYS)).toEqual([])
})

// WI-3: a draft is kept for its typist alone.
test('a draft is kept for its typist alone', async ({ page, drawnCompetition }) => {
  const competition = await drawnCompetition(FIELD)

  await signIn(page, 'Tama')
  await page.goto(`${competition.path}/enter`)
  await page.getByRole('link', { name: /Round 1/ }).click()
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill('7')

  // A second tab in the same browser context — the same phone, now in someone
  // else's hands — signs in as another person.
  const other = await page.context().newPage()
  await signIn(other, 'Pete')
  // Pete is the organiser: he may open the same pilot's page.
  await other.goto(`${competition.path}/score`)
  await other.getByRole('link', { name: /Round 1/ }).click()
  await other.getByRole('navigation', { name: 'Group 1' }).getByRole('link', { name: /Tama/ }).click()

  // He gets the empty form: no restored draft, and nothing of Tama's left in
  // storage (her draft was discarded when he signed in, or would be refused to
  // him when read).
  const hisFlight = other.getByRole('group', { name: 'Flight 1' })
  await expect(hisFlight).toBeVisible()
  await expect(other.getByText('Unsaved entry restored')).toHaveCount(0)
  await expect(hisFlight.getByRole('textbox', { name: 'Flight time (min)' })).toHaveValue('')
  expect(await other.evaluate(DRAFT_KEYS)).toEqual([])
  await other.close()
})

// WI-4: loss of signal. A read retries and then explains; back online, the
// page recovers with no reload.
test('a read that meets a dead signal retries, explains, and recovers', async ({ page, drawnCompetition }) => {
  const competition = await drawnCompetition(FIELD)

  await signIn(page, 'Tama')
  await page.goto(`${competition.path}/enter`)
  await expect(page.getByRole('heading', { name: 'Your entries' })).toBeVisible()

  // Load the entry's code and reads while the signal is up, then step back:
  // the second visit below is the one that meets the dead signal.
  await page.getByRole('link', { name: /Round 1/ }).click()
  await expect(page.getByRole('group', { name: 'Flight 1' })).toBeVisible()
  await page.getByRole('link', { name: '← Your entries' }).click()
  await expect(page.getByRole('heading', { name: 'Your entries' })).toBeVisible()

  // The signal dies.
  await cutSignal(page.context())

  // Open the entry again: its reads must fetch, fail, retry (READ_RETRIES) and
  // then explain — the page's own code is already loaded.
  await page.getByRole('link', { name: /Round 1/ }).click()
  await expect(page.getByRole('alert', { name: "Couldn't load this" })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText("SoarScore can't be reached. Check your connection, then try again.")).toBeVisible()

  // The signal returns: the page recovers with no reload — every read that
  // failed gets its own Try again (the gate's competition read first, then the
  // entry's roster and recording), and the form comes back.
  await restoreSignal(page.context())
  const form = page.getByRole('group', { name: 'Flight 1' })
  for (let i = 0; i < 6 && (await form.count()) === 0; i++) {
    await page.getByRole('button', { name: 'Try again' }).first().click({ timeout: 15_000 })
    // Let the refetch land and the page settle into its next state — another
    // failed read, or the form — before the loop looks again, so a click never
    // meets a stale button (as every-class.spec.ts waits out the guards' scan).
    await page.waitForTimeout(400)
  }
  await expect(form).toBeVisible()
})

// WI-5: a save while offline (owner, 2026-12-21: pin the behaviour down). The
// save fails at its first step; the page fails over to LoadFailed — the form's
// own "Not saved yet" words never get their turn (a finding for the story).
// What was typed survives, and the save completes once the signal returns.
test('a save while offline keeps what was typed, and completes when signal returns', async ({
  page,
  drawnCompetition,
}) => {
  const competition = await drawnCompetition(FIELD)

  await signIn(page, 'Tama')
  await page.goto(`${competition.path}/enter`)
  await page.getByRole('link', { name: /Round 1/ }).click()
  const flight = page.getByRole('group', { name: 'Flight 1' })
  await flight.getByRole('textbox', { name: 'Flight time (min)' }).fill('8')
  await flight.getByRole('textbox', { name: 'Flight time (sec)' }).fill('32')
  await flight.getByRole('textbox', { name: 'Start height (m)' }).fill('150')
  await flight.getByRole('textbox', { name: 'Landing distance (m)' }).fill('2')

  // The signal dies mid-save.
  await cutSignal(page.context())
  await page.getByRole('button', { name: 'Save' }).click()

  // The save fails at its first step, and the page's re-reads fail with it:
  // after the retry window the page explains. The form's "Not saved yet" alert
  // is dispatched only once those re-reads settle — by which time the page has
  // already failed over, so the scorer never sees it.
  await expect(page.getByRole('alert', { name: "Couldn't load this" })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText("SoarScore can't be reached. Check your connection, then try again.")).toBeVisible()
  await expect(page.getByText("isn't saved yet")).toHaveCount(0)

  // The signal returns: the page's Try again brings the form back, with the
  // draft — everything that was typed — restored.
  await restoreSignal(page.context())
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(flight).toBeVisible()
  await expect(page.getByText('Unsaved entry restored')).toBeVisible()
  await expect(flight.getByRole('textbox', { name: 'Flight time (min)' })).toHaveValue('8')

  // The save completes, and the engine's result follows.
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('status', { name: 'Saved' })).toContainText('SoarScore has it.')
  await expect(page.getByRole('region', { name: 'Results' })).toBeVisible()
})
