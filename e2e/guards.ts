// The checks every e2e test gets for free (e2e-foundations.md WI-5), and the
// record the coverage report reads (WI-6).
//
// Fail the test on:
// - a page error (an uncaught exception in the app);
// - a `console.error`;
// - an engine 5xx;
// - an engine 4xx the test did not declare with `expectRefusal(code)`, and a
//   declared refusal that never happened;
// - a serious or critical axe-core violation on a page the journey reached.
//
// The guards follow every page of the test, including the second phone of
// `onAnotherPhone` (e2e/personas.ts), and report all of a test's problems
// together when it ends.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { BrowserContext, ConsoleMessage, Page, Response, TestInfo } from '@playwright/test'
import { ENGINE_PORT } from './engine.mjs'

const ENGINE_ORIGIN = `http://localhost:${ENGINE_PORT}`

export const COVERAGE_DIR = join('test-results', 'e2e-coverage')

/** What a test's guards have seen so far. */
export interface GuardState {
  problems: string[]
  /** Refusal codes the test declared it expects. */
  declared: Set<string>
  /** Declared codes the engine actually sent. */
  seen: Set<string>
  /** `METHOD /path` for each engine call (coverage). */
  calls: Set<string>
  /** Each page path visited, as the browser had it (coverage). */
  routes: Set<string>
  /** Scans in flight, awaited when the test ends. */
  pending: Set<Promise<void>>
  /** Rule ids already reported for a route, so one defect is one problem. */
  reported: Set<string>
}

const states = new WeakMap<TestInfo, GuardState>()

export function newGuardState(testInfo: TestInfo): GuardState {
  const state: GuardState = {
    problems: [],
    declared: new Set(),
    seen: new Set(),
    calls: new Set(),
    routes: new Set(),
    pending: new Set(),
    reported: new Set(),
  }
  states.set(testInfo, state)
  return state
}

/** The guards of a running test, for pages it opens outside its own context. */
export function guardsOf(testInfo: TestInfo): GuardState | undefined {
  return states.get(testInfo)
}

/** Watches every page of `context`, now and later. */
export function attachGuards(context: BrowserContext, state: GuardState): void {
  for (const page of context.pages()) watchPage(page, state)
  context.on('page', (page) => watchPage(page, state))
}

const SETTLE_MS = 700

function watchPage(page: Page, state: GuardState): void {
  page.on('pageerror', (error) => state.problems.push(`page error: ${error.message}`))
  page.on('console', (message) => onConsole(message, state))
  page.on('response', (response) => void onResponse(response, state))
  let timer: NodeJS.Timeout | undefined
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame()) return
    const { pathname } = new URL(frame.url())
    state.routes.add(pathname)
    // Scan once the page has stopped changing route, not on every hop.
    clearTimeout(timer)
    timer = setTimeout(() => track(state, scan(page, state)), SETTLE_MS)
  })
  page.on('close', () => clearTimeout(timer))
}

function onConsole(message: ConsoleMessage, state: GuardState): void {
  if (message.type() !== 'error') return
  // The browser logs every failed fetch as a console error. The engine's
  // refusals are judged by their status and code (onResponse), not here.
  if (message.text().startsWith('Failed to load resource')) return
  state.problems.push(`console.error: ${message.text()}`)
}

async function onResponse(response: Response, state: GuardState): Promise<void> {
  const url = new URL(response.url())
  if (url.origin !== ENGINE_ORIGIN) return
  const request = response.request()
  if (request.method() === 'OPTIONS') return
  const call = `${request.method()} ${url.pathname}`
  state.calls.add(call)
  const status = response.status()
  if (status < 400) return
  if (status >= 500) {
    state.problems.push(`engine ${status} on ${call}`)
    return
  }
  const code = await response
    .json()
    .then((body: unknown) =>
      typeof body === 'object' && body !== null && 'title' in body && typeof body.title === 'string'
        ? body.title
        : `http.${status}`,
    )
    .catch(() => `http.${status}`)
  if (state.declared.has(code)) state.seen.add(code)
  else state.problems.push(`undeclared engine refusal ${status} "${code}" on ${call}`)
}

// ---- accessibility ----------------------------------------------------------

const AXE_SOURCE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

interface AxeViolation {
  id: string
  impact?: string | null
  help: string
  nodes: { target: unknown[] }[]
}

/**
 * Accessibility defects the guards found when they first ran, each tracked in
 * kanban/tech-debt.md ("e2e guards: known axe violations"). Keyed by route
 * and rule, so the same rule on any other route still fails the test, and a
 * fix is a deletion here. A scan sees a page at whatever moment it settles,
 * so a known defect is skipped, not required.
 */
const KNOWN_AXE = new Set([
  '/ aria-required-children',
  '/ color-contrast',
  '/competitions aria-required-children',
  '/competitions color-contrast',
  '/competitions/:id/results color-contrast',
  '/competitions/:id/results/detailed color-contrast',
  '/competitions/:id/results/detailed scrollable-region-focusable',
  '/competitions/:id/organise/day/0/1/1 label-content-name-mismatch',
  '/competitions/:id/organise/day/0/1/1 scrollable-region-focusable',
])

/** Dynamic parts of a path, so a route is one route whatever its ids. */
function shape(pathname: string): string {
  return pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id')
}

function track(state: GuardState, work: Promise<void>): void {
  state.pending.add(work)
  void work.finally(() => state.pending.delete(work))
}

/**
 * Runs axe over the page as it is, and records a problem for each serious or
 * critical violation not already reported on this route. A page that has gone
 * (closed, or navigated mid-scan) is skipped: a scan is a check, not a wait.
 */
export async function scan(page: Page, state: GuardState): Promise<void> {
  if (page.isClosed()) return
  try {
    const violations = await page.evaluate(async (source) => {
      const w = window as unknown as {
        axe?: { run: (context: Document, options: object) => Promise<{ violations: AxeViolation[] }> }
      }
      if (!w.axe) (0, eval)(source)
      const result = await w.axe?.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
        resultTypes: ['violations'],
      })
      return result?.violations ?? []
    }, AXE_SOURCE)
    const route = shape(new URL(page.url()).pathname)
    for (const violation of violations) {
      if (violation.impact !== 'serious' && violation.impact !== 'critical') continue
      const key = `${route} ${violation.id}`
      if (state.reported.has(key) || KNOWN_AXE.has(key)) continue
      state.reported.add(key)
      const where = violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(' '))
        .join(' | ')
      state.problems.push(`axe ${violation.impact} "${violation.id}" on ${route}: ${violation.help} (${where})`)
    }
  } catch {
    // The page navigated or closed under the scan.
  }
}

/** Scans `page` now and waits for it (a page about to be closed). */
export async function scanNow(page: Page, testInfo: TestInfo): Promise<void> {
  const state = states.get(testInfo)
  if (state) await scan(page, state)
}

// ---- end of test ------------------------------------------------------------

export async function finishGuards(state: GuardState, testInfo: TestInfo): Promise<void> {
  await Promise.all(state.pending)
  for (const code of state.declared) {
    if (!state.seen.has(code)) state.problems.push(`declared refusal "${code}" never happened`)
  }
  mkdirSync(COVERAGE_DIR, { recursive: true })
  writeFileSync(
    join(COVERAGE_DIR, `${testInfo.workerIndex}-${testInfo.testId}-${testInfo.retry}.json`),
    JSON.stringify({ calls: [...state.calls], routes: [...state.routes] }),
  )
  // A test that already failed has its own message; the guards add to it only
  // when it passed, so a real failure isn't buried.
  if (testInfo.status === 'passed' && state.problems.length > 0) {
    throw new Error(`The guards found ${state.problems.length} problem(s):\n- ${state.problems.join('\n- ')}`)
  }
  if (testInfo.status !== 'passed' && state.problems.length > 0) {
    console.log(`[guards] ${testInfo.title}:\n- ${state.problems.join('\n- ')}`)
  }
}
