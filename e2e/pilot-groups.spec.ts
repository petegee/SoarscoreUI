// Pilot groups against the real engine (pilot-groups.md WI-7): an organiser
// keeps a group, enters a field from it one person at a time, and the group
// stays theirs alone. Privacy is the engine's (it filters the list by the
// token and refuses another organiser's group), so it is checked here, not
// only against the fake.

import { expect, test } from '@playwright/test'
import { onAnotherPhone, signIn } from './personas'

test('an organiser keeps a pilot group, enters a competitor from it, and no other organiser sees it', async ({
  page,
  browser,
}, testInfo) => {
  // Each project makes its own group and competition in the run's one database.
  const groupName = `Regulars (${testInfo.project.name})`
  let groupPath = ''

  await test.step('the organiser creates a group and adds a competitor to it', async () => {
    await signIn(page, 'Pete')
    await page.goto('/organise/pilot-groups')
    await page.getByRole('textbox', { name: 'New pilot group name' }).fill(groupName)
    await page.getByRole('button', { name: 'Create pilot group' }).click()
    await expect(page.getByRole('heading', { name: groupName })).toBeVisible()
    groupPath = new URL(page.url()).pathname

    await page.getByRole('textbox', { name: 'Add someone' }).fill('Tama')
    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByRole('button', { name: 'Add Tama' }).click()
    const members = page.getByRole('list', { name: `Members of ${groupName}` })
    await expect(members.getByRole('listitem', { name: 'Tama' })).toBeVisible()
    // Read back from the engine, not from the click.
    await page.reload()
    await expect(members.getByRole('listitem', { name: 'Tama' })).toBeVisible()
  })

  await test.step('the organiser enters her from the group on a new competition', async () => {
    await page.goto('/organise/new-competition')
    await page.getByRole('textbox', { name: 'Name' }).fill(`E2E pilot groups (${testInfo.project.name})`)
    await page.getByRole('textbox', { name: 'Location' }).fill('Taupō')
    await page.getByRole('combobox', { name: /^Class/ }).click()
    await page.getByRole('option', { name: 'F5J · RC Electric Powered Thermal Duration Gliders', exact: true }).click()
    await page.getByRole('button', { name: 'Create' }).click()
    await expect(page).toHaveURL(/\/competitions\/[^/]+\/organise$/)

    // The pilot-group picker lives on Prepare · Field.
    await page.getByRole('link', { name: 'Field' }).click()
    await expect(page).toHaveURL(/\/organise\/field$/)
    await page.getByRole('combobox', { name: 'Enter from a pilot group' }).selectOption({ label: groupName })
    await page
      .getByRole('list', { name: `Members of ${groupName}` })
      .getByRole('button', { name: 'Enter Tama' })
      .click()
    await expect(
      page.getByRole('table', { name: 'Competitors' }).getByRole('cell', { name: 'Tama', exact: true }),
    ).toBeVisible()
    await expect(page.getByText('Everyone in this pilot group is already entered.')).toBeVisible()
  })

  await test.step('another organiser neither lists the group nor opens it', async () => {
    await onAnotherPhone(browser, testInfo, 'Mere', async (mere) => {
      await mere.goto('/organise/pilot-groups')
      await expect(mere.getByRole('button', { name: 'Create pilot group' })).toBeVisible()
      await expect(mere.getByText(groupName)).toHaveCount(0)

      await mere.goto(groupPath)
      await expect(mere.getByText("This pilot group isn't yours")).toBeVisible()
    })
  })
})
