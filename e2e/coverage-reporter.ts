// What the e2e run reached (e2e-foundations.md WI-6). The guards (e2e/guards.ts)
// record every engine call and every page path of each test; after the run
// this lists the engine commands and queries `src/` uses that no test called,
// and the routes in `src/router.tsx` no test visited. It only reports: it
// never fails the run. Whether a gap should fail waits until the journeys in
// the other `e2e-` stories are in.

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Reporter } from '@playwright/test/reporter'
import { COVERAGE_DIR } from './guards'

interface Record {
  calls: string[]
  routes: string[]
}

/** The engine paths in the OpenAPI types, as `GET /x` or `POST /x`. */
export function enginePaths(schema: string): string[] {
  const found: string[] = []
  let path: string | undefined
  for (const line of schema.split('\n')) {
    const header = /^ {4}"(\/[^"]*)": \{$/.exec(line)
    if (header) path = header[1]
    else if (path && /^ {8}get: \{$/.test(line)) found.push(`GET ${path}`)
    else if (path && /^ {8}post: \{$/.test(line)) found.push(`POST ${path}`)
  }
  return found
}

/** The engine paths `src/` names in a string literal, outside tests and the generated types. */
export function pathsUsedBySource(files: Map<string, string>, known: string[]): string[] {
  const quoted = new Set<string>()
  for (const [name, text] of files) {
    if (/\.test\.tsx?$/.test(name) || name.endsWith('schema.d.ts') || name.includes('/test/')) continue
    for (const match of text.matchAll(/['"`](\/[a-z][a-z0-9-]*)['"`]/g)) quoted.add(match[1] ?? '')
  }
  return known.filter((call) => quoted.has(call.slice(call.indexOf(' ') + 1)))
}

/** Each route's full path pattern in router.tsx, such as `competitions/$competitionId/score`. */
export function routePatterns(router: string): string[] {
  const routes = new Map<string, { parent: string; path: string | undefined }>()
  for (const match of router.matchAll(
    /const (\w+) = createRoute\(\{\s*getParentRoute: \(\) => (\w+),\s*(?:path: '([^']*)'|id: '[^']*')/g,
  )) {
    routes.set(match[1] ?? '', { parent: match[2] ?? '', path: match[3] })
  }
  const full = (name: string): string => {
    const route = routes.get(name)
    if (!route) return ''
    const own = route.path === undefined || route.path === '/' ? '' : route.path
    return [full(route.parent), own].filter(Boolean).join('/')
  }
  return [...new Set([...routes.keys()].map((name) => `/${full(name)}`))]
}

function matches(pattern: string, pathname: string): boolean {
  const regex = new RegExp(`^${pattern.replace(/\$\w+/g, '[^/]+')}/?$`)
  return regex.test(pathname)
}

function sourceFiles(dir: string, into = new Map<string, string>()): Map<string, string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) sourceFiles(path, into)
    else if (/\.tsx?$/.test(entry.name)) into.set(path, readFileSync(path, 'utf8'))
  }
  return into
}

export default class CoverageReporter implements Reporter {
  onEnd(): void {
    let files: string[]
    try {
      files = readdirSync(COVERAGE_DIR).filter((f) => f.endsWith('.json'))
    } catch {
      return
    }
    const calls = new Set<string>()
    const visited = new Set<string>()
    for (const file of files) {
      const record = JSON.parse(readFileSync(join(COVERAGE_DIR, file), 'utf8')) as Record
      record.calls.forEach((call) => calls.add(call))
      record.routes.forEach((route) => visited.add(route))
    }

    const known = enginePaths(readFileSync('src/api/schema.d.ts', 'utf8'))
    const used = pathsUsedBySource(sourceFiles('src'), known)
    const uncalled = used.filter((call) => !calls.has(call))
    const patterns = routePatterns(readFileSync('src/router.tsx', 'utf8'))
    const unvisited = patterns.filter((pattern) => ![...visited].some((pathname) => matches(pattern, pathname)))

    const lines = [
      '',
      `e2e coverage (report only): ${used.length - uncalled.length} of ${used.length} engine paths src/ uses were called, ` +
        `${patterns.length - unvisited.length} of ${patterns.length} routes visited.`,
      `  Commands never called (${uncalled.filter((c) => c.startsWith('POST')).length}):`,
      ...uncalled.filter((c) => c.startsWith('POST')).map((c) => `    ${c.slice(5)}`),
      `  Queries never called (${uncalled.filter((c) => c.startsWith('GET')).length}):`,
      ...uncalled.filter((c) => c.startsWith('GET')).map((c) => `    ${c.slice(4)}`),
      `  Routes never visited (${unvisited.length}):`,
      ...unvisited.map((r) => `    ${r}`),
      '',
    ]
    console.log(lines.join('\n'))
  }
}
