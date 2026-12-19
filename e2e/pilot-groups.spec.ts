// Pilot groups against the real engine (pilot-groups.md WI-7): an organiser
// keeps a group, enters a field from it one person at a time, and the group
// stays theirs alone. Privacy is the engine's (it filters the list by the
// token and refuses another organiser's group), so it is checked here, not
// only against the fake.

import { expect, test } from './fixtures'
import { onAnotherPhone, signIn } from './personas'

test('an organiser keeps a pilot group, enters a competitor from it, and no other organiser sees it', async ({
  page,
  browser,
  drawnCompetition,
  expectRefusal,
}, testInfo) => {
  // Each project makes its own group and competition in the run's one database.
  const groupName = `Regulars (${testInfo.project.name} ${testInfo.repeatEachIndex})`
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
    // An empty competition, made through the API: the pilot-group picker is what this step is about.
    const { path: competitionPath } = await drawnCompetition({
      classCode: 'F5J',
      pilots: [],
      draw: false,
      name: `E2E pilot groups (${testInfo.project.name} ${testInfo.repeatEachIndex})`,
    })
    await page.goto(`${competitionPath}/organise/field`)

    // The pilot-group picker lives on Prepare · Field.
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
    // The engine refuses another organiser's group, and the page says so.
    expectRefusal('auth.forbidden')
    await onAnotherPhone(browser, testInfo, 'Mere', async (mere) => {
      await mere.goto('/organise/pilot-groups')
      await expect(mere.getByRole('button', { name: 'Create pilot group' })).toBeVisible()
      await expect(mere.getByText(groupName)).toHaveCount(0)

      await mere.goto(groupPath)
      await expect(mere.getByText("This pilot group isn't yours")).toBeVisible()
    })
  })
})
