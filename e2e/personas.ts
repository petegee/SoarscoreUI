// The persona tokens the e2e engine printed at startup, read from its log
// (e2e/engine.mjs). The engine seeds the personas before it serves a request,
// so by the time Playwright sees it up, every token is in the log; the poll
// only covers the log stream's flush.

import { readFileSync } from 'node:fs'
import { expect, type Browser, type Page, type Request, type TestInfo } from '@playwright/test'
import { ENGINE_LOG } from './engine.mjs'
import { attachGuards, guardsOf, scanNow } from './guards'

/** The personas in e2e/appsettings.E2E.json. */
export type Persona = 'Pete' | 'Tama' | 'Mere' | 'FieldRig'

const TOKEN_LINE = /Mock persona "(\w+)" <[^>]*> — Authorization: Bearer (\S+)/g

function readTokens(): Map<string, string> {
  const log = readFileSync(ENGINE_LOG, 'utf8')
  return new Map([...log.matchAll(TOKEN_LINE)].map((match) => [match[1] ?? '', match[2] ?? '']))
}

export async function tokenFor(persona: Persona): Promise<string> {
  await expect
    .poll(() => readTokens().get(persona), { message: `the token for persona "${persona}" in ${ENGINE_LOG}` })
    .toBeTruthy()
  return readTokens().get(persona) ?? ''
}

/** Signs in through the development sign-in, as a developer pasting the token would. */
export async function signIn(page: Page, persona: Persona): Promise<void> {
  await signInWith(page, await tokenFor(persona))
}

/** Pastes any token into the development sign-in. */
export async function signInWith(page: Page, token: string): Promise<void> {
  // A first load can be cut short by the host's network changing under
  // Chromium (net::ERR_NETWORK_CHANGED on a request), which leaves the app
  // unrendered. That is the machine, not the app: load once more, and only
  // when a request on this load failed that way. Any other failure fails.
  const networkChanged = { hit: false }
  const onFailed = (request: Request): void => {
    if (request.failure()?.errorText.includes('ERR_NETWORK_CHANGED')) networkChanged.hit = true
  }
  page.on('requestfailed', onFailed)
  try {
    await page.goto('/').catch(async (error: unknown) => {
      if (!networkChanged.hit) throw error
      console.warn('[e2e] sign-in page load hit net::ERR_NETWORK_CHANGED; loading again')
      networkChanged.hit = false
      await page.goto('/')
    })
    const field = page.getByLabel('Persona token')
    const rendered = await field.waitFor({ timeout: 15_000 }).then(
      () => true,
      () => false,
    )
    if (!rendered && networkChanged.hit) {
      console.warn('[e2e] sign-in page load hit net::ERR_NETWORK_CHANGED; reloading once')
      await page.reload()
    }
  } finally {
    page.off('requestfailed', onFailed)
  }
  const field = page.getByLabel('Persona token')
  await field.waitFor()
  await field.fill(token)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/**
 * Runs `act` on a second phone signed in as `persona`: its own browser
 * context, so its sign-in is its own, and always closed. Playwright traces it
 * alongside the test's own page.
 */
export async function onAnotherPhone(
  browser: Browser,
  testInfo: TestInfo,
  persona: Persona,
  act: (page: Page) => Promise<void>,
): Promise<void> {
  const context = await browser.newContext({ ...testInfo.project.use })
  const guards = guardsOf(testInfo)
  if (guards) attachGuards(context, guards)
  try {
    const page = await context.newPage()
    await signIn(page, persona)
    await act(page)
    await scanNow(page, testInfo)
  } finally {
    await context.close()
  }
}
