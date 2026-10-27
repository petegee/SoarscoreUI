// The persona tokens the e2e engine printed at startup, read from its log
// (e2e/engine.mjs). The engine seeds the personas before it serves a request,
// so by the time Playwright sees it up, every token is in the log; the poll
// only covers the log stream's flush.

import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { ENGINE_LOG } from './engine.mjs'

/** The personas in e2e/appsettings.E2E.json. */
export type Persona = 'Pete' | 'Tama' | 'FieldRig'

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
  await page.goto('/')
  await page.getByLabel('Persona token').fill(token)
  await page.getByRole('button', { name: 'Sign in' }).click()
}
