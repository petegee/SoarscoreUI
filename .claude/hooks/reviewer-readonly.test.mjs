// reviewer-readonly.mjs: the ui-reviewer agent's Bash only reads.

import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { problems } from './reviewer-readonly.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const HOOK = path.join(HERE, 'reviewer-readonly.mjs')
const UI = '/home/pete/Source/SoarscoreUI'

describe('reviewer-readonly', () => {
  it.each([
    'git diff',
    'git diff main...HEAD --stat',
    'git status --short && git log --oneline -10',
    'git show HEAD~1:src/score/capture.ts | head -40',
    'rg -n "useEffect" src/score',
    'sed -n 220,240p src/score/capture.ts',
    'npm run lint',
    'git branch --show-current',
    'git diff 2>/dev/null | wc -l',
  ])('allows %s', (command) => {
    expect(problems(command, UI)).toEqual([])
  })

  it.each([
    'git commit -am "fix"',
    'git checkout -- src',
    'git stash',
    'git branch -D old',
    'git -c core.pager="rm -rf src" log',
    'git diff --output=/tmp/x.diff',
    'npm test',
    'npm run lint -- --fix',
    'rm src/score/draft.ts',
    'sed -i s/a/b/ src/App.tsx',
    'echo x > src/x.ts',
    'node scripts/check-bundle.mjs',
    'git diff --name-only | xargs rm',
  ])('blocks %s', (command) => {
    expect(problems(command, UI)).not.toEqual([])
  })

  it('blocks with exit 2 as a hook', () => {
    const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git commit -am x' }, cwd: UI })
    const result = spawnSync(process.execPath, [HOOK], { input, encoding: 'utf8' })
    expect(result.status).toBe(2)
    expect(result.stderr).toContain('ui-reviewer agent only reads')
  })
})
