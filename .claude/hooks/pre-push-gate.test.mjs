// pre-push-gate.mjs: lint, format check, build and test before any git push.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { STEPS, findPush, runGate } from './pre-push-gate.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const GATE = path.join(HERE, 'pre-push-gate.mjs')
const UI = '/home/pete/Source/SoarscoreUI'
const here = { cwd: UI, projectDir: UI }

const projects = []
/** A throwaway project whose npm scripts pass, or fail as told. */
function project(failing = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-push-gate-'))
  projects.push(dir)
  const script = (name) =>
    failing[name]
      ? `node -e "console.log('${name} output'); console.error('${failing[name]}'); process.exit(3)"`
      : `node -e "console.log('${name} ok')"`
  const scripts = {
    lint: script('lint'),
    'format:check': script('format:check'),
    build: script('build'),
    test: script('test'),
  }
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'gate-fixture', private: true, scripts }))
  return dir
}
afterAll(() => projects.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })))

function hook(command, dir) {
  const input = { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: dir }
  const result = spawnSync(process.execPath, [GATE], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  })
  return { status: result.status, stderr: result.stderr }
}

describe('which commands push', () => {
  it.each([
    'git push',
    'git push -u origin HEAD',
    'git -C . push',
    'git --no-pager push --dry-run',
    'npm test && git push origin main',
    `cd ${UI} && git push`,
    "git commit -m \"$(cat <<'EOF'\nDon't (yet) push\nEOF\n)\" && git push",
    'env GIT_TRACE=1 git push',
    '(git push)',
  ])('%s pushes', (command) => {
    expect(findPush(command, here)).not.toBeNull()
  })

  it.each([
    'git status',
    'git log --grep push',
    'echo git push',
    'git commit -m "push the button"',
    'git -C /home/pete/Source/NdcScore push',
    'cd /tmp && git push',
  ])('%s does not push this project', (command) => {
    expect(findPush(command, here)).toBeNull()
  })
})

describe('the gate', () => {
  it('runs what CI runs, in that order: lint, format check, build, test', () => {
    expect(STEPS).toEqual([['run', 'lint'], ['run', 'format:check'], ['run', 'build'], ['test']])
  })

  it('passes when lint, format check, build and test all pass', () => {
    expect(runGate(project())).toBeNull()
  }, 30_000)

  it('stops at the first failure and keeps the tail of its output', () => {
    const failure = runGate(project({ build: 'boom: TS2345' }))
    expect(failure).toMatchObject({ label: 'npm run build', status: 3 })
    expect(failure.tail).toContain('boom: TS2345')
  }, 30_000)

  it('stops on unformatted code before building', () => {
    const failure = runGate(project({ 'format:check': '[warn] src/App.tsx', build: 'should not run' }))
    expect(failure).toMatchObject({ label: 'npm run format:check', status: 3 })
    expect(failure.tail).toContain('[warn] src/App.tsx')
    expect(failure.tail).not.toContain('should not run')
  }, 30_000)

  it('blocks a push with exit 2, naming the failing step', () => {
    const { status, stderr } = hook('git push origin main', project({ test: '1 failed' }))
    expect(status).toBe(2)
    expect(stderr).toContain('`npm test` failed (exit 3)')
    expect(stderr).toContain('1 failed')
  }, 30_000)

  it('lets the push through with exit 0 when everything passes', () => {
    expect(hook('git push', project())).toEqual({ status: 0, stderr: '' })
  }, 30_000)

  it("doesn't run anything for a command that isn't a push", () => {
    expect(hook('git status', project({ lint: 'should not run' }))).toEqual({ status: 0, stderr: '' })
  })
})
