// Steps several journeys share (e2e-foundations.md WI-2).

import { expect, type Locator, type Page, type TestInfo } from '@playwright/test'

/**
 * The main navigation, opened. On the phone project it sits behind the burger;
 * on the desktop project it is already there. Returns the "Main" navigation so
 * the caller can pick a link from it. It waits for the Competitions link every
 * person sees, so a link found absent afterwards means absent, not "not open
 * yet".
 */
export async function openNav(page: Page, testInfo: TestInfo): Promise<Locator> {
  if (testInfo.project.name === 'phone') {
    await page.getByRole('button', { name: 'Open navigation' }).click()
  }
  const nav = page.getByRole('navigation', { name: 'Main' })
  await expect(nav.getByRole('link', { name: 'Competitions' })).toBeVisible()
  return nav
}

/**
 * Presses Save and waits for the page's own "Saved." before returning, so the
 * next step reads what the engine now holds, not a racing in-flight command.
 * That race was the phone flake in kanban/tech-debt.md.
 */
export async function saveAndWait(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible()
}
