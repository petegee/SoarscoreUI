// Sign-in → who-am-i against the real engine (e2e-against-the-real-engine.md
// WI-2; sign-in-and-identity.md). Each persona signs in with the token the
// engine minted, and the app shows what the engine says that person may do.

import { expect, test } from './fixtures'
import { openNav } from './helpers'
import { signIn, signInWith, tokenFor } from './personas'

test('an organiser signs in, sees the globals and their role, and signs out', async ({ page }, testInfo) => {
  await signIn(page, 'Pete')

  await expect(page.getByRole('heading', { name: 'Competitions', level: 1 })).toBeVisible()
  const nav = await openNav(page, testInfo)
  await expect(nav.getByRole('link', { name: 'Pilot groups' })).toBeVisible()

  await page.getByRole('button', { name: 'Pete' }).click()
  await expect(page.getByRole('menu')).toContainText('Organiser')
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByLabel('Persona token')).toBeVisible()
})

test('a competitor signs in without the organiser’s area', async ({ page }, testInfo) => {
  await signIn(page, 'Tama')

  // A competitor's landing goes to their own entries; the full list is at
  // /competitions (competitor-shell.md WI-2).
  await page.goto('/competitions')
  await expect(page.getByRole('heading', { name: 'Competitions', level: 1 })).toBeVisible()
  const nav = await openNav(page, testInfo)
  await expect(nav.getByRole('link', { name: 'Pilot groups' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Tama' }).click()
  await expect(page.getByRole('menu')).toContainText('Competitor')
})

test('a person with no role yet signs in and is told so', async ({ page }, testInfo) => {
  await signIn(page, 'FieldRig')

  await expect(page.getByRole('heading', { name: 'Competitions', level: 1 })).toBeVisible()
  const nav = await openNav(page, testInfo)
  await expect(nav.getByRole('link', { name: 'Pilot groups' })).toHaveCount(0)
  await page.getByRole('button', { name: 'FieldRig' }).click()
  await expect(page.getByRole('menu')).toContainText('No role yet')
})

test('a token the engine did not sign is refused, and the person is asked to sign in again', async ({
  page,
  expectRefusal,
}) => {
  expectRefusal('auth.notAuthenticated')
  // A real persona token with its signature swapped: well formed, so the
  // development sign-in sends it, but the engine can't verify it.
  const [header, payload] = (await tokenFor('Pete')).split('.')
  await signInWith(page, `${header ?? ''}.${payload ?? ''}.${'A'.repeat(43)}`)

  await expect(page.getByText('Your sign-in has expired. Sign in again.')).toBeVisible()
})
