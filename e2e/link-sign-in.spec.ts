// Linking a sign-in to a person against the real engine (link-sign-in.md).
// That one sign-in belongs to one person is the engine's unique index, which
// the fake engine only imitates.

import { expect, test } from './fixtures'
import { openNav } from './helpers'
import { signIn } from './personas'

test("an organiser links a second sign-in to a person, and can't link someone else's", async ({
  page,
  expectRefusal,
}, testInfo) => {
  // Each project links its own sign-in in the run's one database.
  const userId = `facebook|e2e-${testInfo.project.name}-${testInfo.repeatEachIndex}-${testInfo.retry}`
  const signIns = page.getByRole('list', { name: 'Sign-ins for Mere' })

  await signIn(page, 'Pete')
  const nav = await openNav(page, testInfo)
  await nav.getByRole('link', { name: 'People' }).click()
  await page.getByRole('textbox', { name: 'Find a person' }).fill('Mere')
  await page.getByRole('link', { name: 'Open Mere' }).click()
  await expect(signIns).toContainText('mock|mere')

  await test.step('links a new sign-in', async () => {
    await page.getByRole('textbox', { name: 'User ID' }).fill(userId)
    await page.getByRole('button', { name: 'Link sign-in' }).click()
    await page.getByRole('button', { name: 'Yes, link it' }).click()
    await expect(page.getByText('Linked. Mere can now sign in with Facebook.')).toBeVisible()
    // Read back from the engine, not from the click.
    await page.reload()
    await expect(signIns).toContainText(userId)
  })

  await test.step("is refused another person's sign-in", async () => {
    expectRefusal('eventStore.uniqueConstraintViolation')
    await page.getByRole('textbox', { name: 'User ID' }).fill('mock|tama')
    await page.getByRole('button', { name: 'Link sign-in' }).click()
    await page.getByRole('button', { name: 'Yes, link it' }).click()
    await expect(page.getByRole('alert')).toContainText('already belongs to someone else')
    await expect(signIns).not.toContainText('mock|tama')
  })
})
