// guard-soarscore2.mjs: the PreToolUse hook for CLAUDE.md law 1.

import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { judge } from './guard-soarscore2.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const GUARD = path.join(HERE, 'guard-soarscore2.mjs')
const PROJECT = path.resolve(HERE, '../..')
const UI = '/home/pete/Source/SoarscoreUI'

/** Runs the hook as Claude Code does: JSON on stdin, verdict in the exit code. */
function hook(command, cwd = UI, toolName = 'Bash') {
  const input = { hook_event_name: 'PreToolUse', tool_name: toolName, tool_input: { command }, cwd }
  const result = spawnSync(process.execPath, [GUARD], { input: JSON.stringify(input), encoding: 'utf8' })
  return { status: result.status, stderr: result.stderr }
}

const allowed = (command, cwd = UI) => expect(judge(command, { cwd }), command).toBeNull()
const blocked = (command, cwd = UI) => {
  const verdict = judge(command, { cwd })
  expect(verdict, command).not.toBeNull()
  return verdict.problems.join('\n')
}

describe('guard-soarscore2 as a hook', () => {
  it('lets a read of SoarScore2 through with exit 0', () => {
    expect(hook('grep -rn "MapCommand" ~/Source/SoarScore2/src | head -20')).toEqual({ status: 0, stderr: '' })
  })

  it('blocks git in SoarScore2 with exit 2, citing law 1 and what to do instead', () => {
    const { status, stderr } = hook('git -C ~/Source/SoarScore2 status')
    expect(status).toBe(2)
    expect(stderr).toContain('law 1')
    expect(stderr).toContain('Read, Grep and Glob')
    expect(stderr).toContain('ss_<what>.md')
    expect(stderr).toContain('kanban/blocked/')
  })

  it('reads the command from the Monitor and terminal tools too', () => {
    expect(hook('git -C ~/Source/SoarScore2 status', UI, 'Monitor').status).toBe(2)
    expect(hook('git -C ~/Source/SoarScore2 status', UI, 'mcp__terminal__run_in_terminal').status).toBe(2)
  })

  it('passes tool calls without a command, and unrelated commands', () => {
    const input = JSON.stringify({ tool_name: 'Monitor', tool_input: { ws: { url: 'wss://example.test' } }, cwd: UI })
    expect(spawnSync(process.execPath, [GUARD], { input, encoding: 'utf8' }).status).toBe(0)
    expect(hook('npm test').status).toBe(0)
  })

  it('tells a shell sitting in SoarScore2 to cd back first', () => {
    const { status, stderr } = hook('npm test', '/home/pete/Source/SoarScore2')
    expect(status).toBe(2)
    expect(stderr).toContain('cd "$CLAUDE_PROJECT_DIR"')
  })

  it("doesn't tell a shell outside SoarScore2 to cd back", () => {
    const { status, stderr } = hook('cd ~/Source/SoarScore2 && git status')
    expect(status).toBe(2)
    expect(stderr).not.toContain('cd "$CLAUDE_PROJECT_DIR"')
  })
})

describe('allowed reads', () => {
  it.each([
    'cat ~/Source/SoarScore2/README.md',
    'head -50 /home/pete/Source/SoarScore2/src/Soarscore.Api/Commands/Commands.cs',
    'tail -n 20 $HOME/Source/SoarScore2/docs/users.md',
    'grep -rn "capture" ~/Source/SoarScore2/docs | head -20',
    'rg -n "class-definition" ${HOME}/Source/SoarScore2/src',
    'ls -la ~/Source/SoarScore2/.claude/skills',
    'find ~/Source/SoarScore2 -name "*.cs" -path "*Auth*"',
    'sed -n 1,40p ~/Source/SoarScore2/src/Soarscore.Application/Auth/CommandPolicyTable.cs',
    'wc -l ~/Source/SoarScore2/docs/*.md',
    'diff ~/Source/SoarScore2/docs/users.md docs/architecture.md',
    'jq .paths ~/Source/SoarScore2/openapi.json',
    'stat ~/Source/SoarScore2 && file ~/Source/SoarScore2/README.md',
    'tree -L 2 ~/Source/SoarScore2/src',
    'cd ~/Source/SoarScore2 && ls src && grep -rn Draw src | wc -l',
    'grep -rn "Penalty" ~/Source/SoarScore2/src > /tmp/penalties.txt 2>/dev/null',
    'cat ~/Source/SoarScore2/README.md | tee /tmp/engine-readme.md',
    'for f in ~/Source/SoarScore2/docs/*.md; do head -3 "$f"; done',
    'ls ~/Source/*',
  ])('%s', (command) => allowed(command))
})

describe('the README engine build', () => {
  it('allows it with the artifacts path in a variable set in the same command', () => {
    allowed(
      'ENGINE="$HOME/.cache/soarscore-engine"\n' +
        'dotnet build ~/Source/SoarScore2/src/Soarscore.Api/Soarscore.Api.csproj --artifacts-path "$ENGINE"',
    )
  })

  it('allows it with a literal artifacts path outside the tree', () => {
    allowed(
      'dotnet build ~/Source/SoarScore2/src/Soarscore.Api/Soarscore.Api.csproj --artifacts-path=/home/pete/.cache/soarscore-engine',
    )
  })

  it('blocks a build without --artifacts-path, since bin/ and obj/ would land in the tree', () => {
    expect(blocked('dotnet build ~/Source/SoarScore2/src/Soarscore.Api/Soarscore.Api.csproj')).toContain(
      '--artifacts-path',
    )
  })

  it('blocks artifacts inside SoarScore2, or a path it cannot see', () => {
    expect(
      blocked('dotnet build ~/Source/SoarScore2/Soarscore.sln --artifacts-path ~/Source/SoarScore2/artifacts'),
    ).toContain('inside SoarScore2')
    expect(blocked('dotnet build ~/Source/SoarScore2/Soarscore.sln --artifacts-path "$ENGINE"')).toContain("can't tell")
  })

  it('blocks every other dotnet command', () => {
    blocked('dotnet test ~/Source/SoarScore2')
    blocked('cd ~/Source/SoarScore2 && dotnet restore')
  })
})

describe('git', () => {
  it.each([
    'git -C ~/Source/SoarScore2 status',
    'git -C /home/pete/Source/SoarScore2 log --oneline',
    'cd ~/Source/SoarScore2 && git commit -am "wip"',
    'cd ~/Source/SoarScore2; git checkout -b ui-change',
    '(cd ~/Source/SoarScore2 && git stash)',
    'echo "$(git -C ~/Source/SoarScore2 rev-parse HEAD)"',
    'cd ../SoarScore2 && git pull',
    'D=~/Source/SoarScore2; git -C "$D" push',
    'cd /home/pete/Source/soarscore2 && git status',
  ])('blocks %s', (command) => {
    expect(blocked(command)).toContain('git is never run against SoarScore2')
  })

  it('blocks git from a shell already sitting in SoarScore2', () => {
    expect(judge('git status', { cwd: '/home/pete/Source/SoarScore2/src' })).toMatchObject({ fromInside: true })
  })

  it('lets a shell in SoarScore2 cd back out before running anything', () => {
    allowed(`cd ${PROJECT} && npm test`, '/home/pete/Source/SoarScore2')
  })
})

describe('writes into SoarScore2', () => {
  it.each([
    ['echo x > ~/Source/SoarScore2/notes.txt', 'inside SoarScore2'],
    ['echo x >> $HOME/Source/SoarScore2/notes.txt', 'inside SoarScore2'],
    ['npm run api:generate &> /home/pete/Source/SoarScore2/log.txt', 'inside SoarScore2'],
    ['cat ~/Source/SoarScore2/README.md 2> ~/Source/SoarScore2/err.txt', 'inside SoarScore2'],
    ['cat README.md | tee ~/Source/SoarScore2/README.md', 'tee writes'],
    ['cat <<EOF > ~/Source/SoarScore2/x.md\nhello\nEOF', 'inside SoarScore2'],
    ['cd ~/Source/SoarScore2 && echo x > notes.txt', 'inside SoarScore2'],
  ])('blocks %s', (command, reason) => {
    expect(blocked(command)).toContain(reason)
  })

  it.each([
    'rm ~/Source/SoarScore2/README.md',
    'rm -rf ~/Source/SoarScore2/bin ~/Source/SoarScore2/obj',
    'rm -rf ~/Source/*/obj',
    'cp docs/x.md ~/Source/SoarScore2/docs/',
    'mv ~/Source/SoarScore2/a ~/Source/SoarScore2/b',
    'for f in ~/Source/SoarScore2/*.md; do rm "$f"; done',
    'grep -rl TODO ~/Source/SoarScore2/src | xargs rm',
    "python3 -c \"open('/home/pete/Source/SoarScore2/x', 'w').write('y')\"",
    'bash -c "touch ~/Source/SoarScore2/x"',
    'cd ~/Source/SoarScore2 && npm install',
  ])('blocks %s', (command) => {
    expect(blocked(command)).toMatch(/isn't a read-only program/)
  })

  it.each([
    'sed -i s/a/b/ ~/Source/SoarScore2/README.md',
    'sed -i.bak "s/a/b/" ~/Source/SoarScore2/README.md',
    'sed --in-place -e "s/a/b/" ~/Source/SoarScore2/README.md',
    "sed -n 'w /tmp/x' ~/Source/SoarScore2/README.md",
    "sed -n 's/a/b/w /tmp/x' ~/Source/SoarScore2/README.md",
    "sed '1e touch x' ~/Source/SoarScore2/README.md",
  ])('blocks %s', (command) => {
    expect(blocked(command)).toContain('sed')
  })

  it.each([
    'find ~/Source/SoarScore2 -name "*.orig" -delete',
    'find ~/Source/SoarScore2 -name "*.cs" -exec sed -i s/a/b/ {} +',
  ])('blocks %s', (command) => {
    expect(blocked(command)).toContain('find')
  })

  it.each(['cd ~/Source/SoarScore2 && graphify update .', 'graphify update ~/Source/SoarScore2'])(
    'blocks %s',
    (command) => {
      expect(blocked(command)).toContain('graphify')
    },
  )
})

describe('commands that never reach SoarScore2', () => {
  it.each([
    'npm test',
    'npm run lint && npm run build',
    'git status && git diff --stat',
    'git commit -m "Add the ss_ hand-over for SoarScore2"',
    "git commit -m \"$(cat <<'EOF'\nDon't touch SoarScore2 (law 1)\nEOF\n)\"",
    'grep -rn "SoarScore2" CLAUDE.md docs/ kanban/',
    'rm -rf dist node_modules/.vite',
    'cd /tmp && rm -rf scratch',
    'rm -rf ~/Source/SoarScore2-old',
    'rm ~/.claude/projects/-home-pete-Source-SoarScore2/old.jsonl',
    'cat ~/.cache/soarscore-engine/engine.log | grep Mock',
    'cd "$HOME/.cache/soarscore-engine/bin/Soarscore.Api/debug" && dotnet Soarscore.Api.dll --urls http://localhost:5000',
    'sed -i s/a/b/ src/score/capture.ts',
  ])('%s', (command) => allowed(command))
})
