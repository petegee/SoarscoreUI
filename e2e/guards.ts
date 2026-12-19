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
  /** Scans and response classifications in flight, awaited when the test ends. */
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
  page.on('response', (response) => track(state, onResponse(response, state)))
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
 * pattern, rule and the violating node's target selector, so only the known
 * nodes are skipped: a new node of the same rule on the same route, or the
 * same rule on any other route, still fails the test. A fix is a deletion
 * here. A scan sees a page at whatever moment it settles, so a known defect
 * is skipped, not required. Generated Mantine ids (`#mantine-xxxx-...`) change
 * on every load, so they match as a pattern.
 */
interface KnownAxe {
  route: RegExp
  rule: string
  target: RegExp
}

const KNOWN_AXE: KnownAxe[] = [
  { route: /^\/$/, rule: 'aria-required-children', target: /^#mantine-\w+-dropdown$/ },
  { route: /^\/$/, rule: 'color-contrast', target: /^\.m_9bfac126$|^\.m_5476e0d3$|^div\[data-size="xs"\]$/ },
  {
    route: /^\/competitions$/,
    rule: 'color-contrast',
    target: /^\.m_9bfac126$|^\.m_5476e0d3$|^div\[data-size="xs"\]$/,
  },
  { route: /^\/competitions$/, rule: 'aria-required-children', target: /^#mantine-\w+-dropdown$/ },
  {
    route: /^\/competitions\/:id\/results$/,
    rule: 'color-contrast',
    target: /^tr:nth-child\(\d+\) > td:nth-child\(2\) > \.m_849cf0da\.mantine-Anchor-root\[data-underline="hover"\]$/,
  },
  {
    route: /^\/competitions\/:id\/results\/detailed$/,
    rule: 'color-contrast',
    target: /^#mantine-\w+-(title|body > .+ > p\[data-size="(sm|xs)"\])$/,
  },
  {
    route: /^\/competitions\/:id\/results\/detailed$/,
    rule: 'scrollable-region-focusable',
    target:
      /^\.m_6d731127\.mantine-Stack-root:nth-child\(\d+\) > \.m_a100c15\.mantine-TableScrollContainer-scrollContainer\.m_d57069b5 > \.m_c0783ff9\.mantine-ScrollArea-viewport\[data-offset-scrollbars="x"\]$/,
  },
  {
    route: /^\/competitions\/:id\/organise\/day\/\d+\/\d+\/\d+$/,
    rule: 'label-content-name-mismatch',
    target: /(^|> )button\[aria-label="Annul this entry"\](\[[^\]]*\])*$/,
  },
  {
    route: /^\/competitions\/:id\/score\/\d+\/\d+\/\d+$/,
    rule: 'color-contrast',
    target: /^\.m_\w+\.mantine-NavLink-root\[data-disabled="true"\] > /,
  },
  { route: /^\/organise\/new-competition$/, rule: 'scrollable-region-focusable', target: /^\.m_c0783ff9$/ },
  // The same table scroller, as axe names it when it is the page's only one.
  { route: /^\/competitions\/:id\/results\/detailed$/, rule: 'scrollable-region-focusable', target: /^\.m_c0783ff9$/ },
  {
    route: /^\/competitions\/:id\/organise\/day\/\d+\/\d+\/\d+$/,
    rule: 'aria-prohibited-attr',
    target: /^\.m_b34414df$/,
  },
  {
    route: /^\/competitions\/:id\/organise\/day\/\d+\/\d+\/\d+$/,
    rule: 'scrollable-region-focusable',
    target: /^\.m_c0783ff9$/,
  },
  // e2e-reflights.md: the reflights section on the task-round detail.
  {
    route: /^\/competitions\/:id\/organise\/day\/\d+\/\d+\/\d+$/,
    rule: 'label-content-name-mismatch',
    target: /(^|> )button(\[aria-label="[^"]+"\])?(\[data-variant="light"\])?(\[data-size="xs"\])?$/,
  },
  {
    route: /^\/competitions\/:id\/organise\/day\/\d+\/\d+\/\d+$/,
    rule: 'scrollable-region-focusable',
    target:
      /^\.m_6d731127\.mantine-Stack-root:nth-child\(\d+\) > \.m_a100c15\.mantine-TableScrollContainer-scrollContainer\.m_d57069b5 > \.m_c0783ff9\.mantine-ScrollArea-viewport\[data-offset-scrollbars="x"\]$/,
  },
  {
    route: /^\/competitions\/:id\/results$/,
    rule: 'color-contrast',
    target: /^tr:nth-child\(\d+\) > td:nth-child\(2\) > p\[data-size="xs"\]$/,
  },
]

function isKnown(route: string, rule: string, target: string): boolean {
  return KNOWN_AXE.some((known) => known.rule === rule && known.route.test(route) && known.target.test(target))
}

/** Dynamic parts of a path, so a route is one route whatever its ids. */
function shape(pathname: string): string {
  return pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, ':id')
}

/** The page went away or changed under a scan or a read. */
const NAVIGATED_AWAY =
  /Execution context was destroyed|Target (page, context or browser )?has been closed|Target closed|navigat|frame was detached/i

function track(state: GuardState, work: Promise<void>): void {
  state.pending.add(work)
  void work.finally(() => state.pending.delete(work))
}

/**
 * Runs axe over the page as it is, and records a problem for each serious or
 * critical violation not already reported on this route. A page that has gone
 * (closed, or navigated mid-scan) is skipped: a scan is a check, not a wait.
 */
export function scan(page: Page, state: GuardState): Promise<void> {
  // axe refuses a second run on a page while one is in flight, so a page's
  // scans queue behind each other.
  const run = (scanning.get(page) ?? Promise.resolve()).then(() => scanOnce(page, state))
  scanning.set(page, run)
  return run
}

const scanning = new WeakMap<Page, Promise<void>>()

async function scanOnce(page: Page, state: GuardState): Promise<void> {
  if (page.isClosed()) return
  let violations: AxeViolation[]
  try {
    violations = await page.evaluate(async (source) => {
      const w = window as unknown as {
        axe?: { run: (context: Document, options: object) => Promise<{ violations: AxeViolation[] }> }
      }
      if (!w.axe) (0, eval)(source)
      if (!w.axe) throw new Error('axe-core did not load into the page')
      const result = await w.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
        resultTypes: ['violations'],
      })
      return result.violations
    }, AXE_SOURCE)
  } catch (error) {
    // Only a page that went away under the scan is skipped; anything else
    // (axe missing, axe throwing) is a defect in the guard and fails the test.
    const message = error instanceof Error ? error.message : String(error)
    if (page.isClosed() || NAVIGATED_AWAY.test(message)) return
    state.problems.push(`axe scan failed on ${page.url()}: ${message}`)
    return
  }
  const route = shape(new URL(page.url()).pathname)
  for (const violation of violations) {
    if (violation.impact !== 'serious' && violation.impact !== 'critical') continue
    const unknown = violation.nodes.filter((node) => !isKnown(route, violation.id, node.target.join(' ')))
    if (unknown.length === 0) continue
    const key = `${route} ${violation.id} ${unknown.map((node) => node.target.join(' ')).join('|')}`
    if (state.reported.has(key)) continue
    state.reported.add(key)
    const where = unknown
      .slice(0, 3)
      .map((node) => node.target.join(' '))
      .join(' | ')
    state.problems.push(`axe ${violation.impact} "${violation.id}" on ${route}: ${violation.help} (${where})`)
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
