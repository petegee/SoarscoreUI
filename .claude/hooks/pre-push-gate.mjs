#!/usr/bin/env node
// PreToolUse hook: CI's checks before any `git push`. A push to main deploys
// (README "Deploy"), so a push runs `npm run lint`, `npm run format:check`,
// `npm run build` and `npm test` in the project first, and is blocked (exit code 2) with the tail
// of the failing output if any of them fails. `npm run api:check` stays with
// CI: it needs the deployed engine.
//
// Pushes from another repository (git -C elsewhere, or cd'd elsewhere) aren't
// this project's and pass. Tests: pre-push-gate.test.mjs (npm test).

import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { commandOf, gitCommand, parse, readStdin, startDirectory, walk } from './lib/shell.mjs'

export const STEPS = [['run', 'lint'], ['run', 'format:check'], ['run', 'build'], ['test']]

const within = (dir, root) => dir === root || dir.startsWith(`${root}${path.sep}`)

/** The `git push` in a command line that pushes this project, or null. */
export function findPush(command, { cwd, projectDir }) {
  for (const run of walk(parse(command), { cwd })) {
    if (run.program !== 'git') continue
    const git = gitCommand(run.argv)
    if (git.subcommand !== 'push') continue
    let dir = run.cwd
    for (const d of git.dirs) dir = dir === null || d.includes('$') ? null : path.resolve(dir, d)
    if (dir !== null && !within(path.resolve(dir), path.resolve(projectDir))) continue
    return run
  }
  return null
}

/** Runs the steps in order; returns the first failure, or null when all pass. */
export function runGate(projectDir, steps = STEPS) {
  for (const step of steps) {
    const label = `npm ${step.join(' ')}`
    const result = spawnSync(`npm ${step.join(' ')} 2>&1`, {
      cwd: projectDir,
      shell: true,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
    })
    if (result.status !== 0) {
      const output = `${result.stdout ?? ''}${result.error ? `\n${result.error.message}` : ''}`
      return {
        label,
        status: result.status,
        signal: result.signal,
        tail: output.trimEnd().split('\n').slice(-40).join('\n'),
      }
    }
  }
  return null
}

export function message(failure) {
  const how =
    failure.status === null ? `was stopped (${failure.signal ?? 'no exit status'})` : `failed (exit ${failure.status})`
  return [
    `Push blocked by the pre-push gate: \`${failure.label}\` ${how}.`,
    'A push to main deploys, so lint, format, build and test must be green first (CLAUDE.md "Definition of done"). Fix it, then push again.',
    '',
    `Last lines of \`${failure.label}\`:`,
    failure.tail,
  ].join('\n')
}

async function main() {
  const raw = await readStdin()
  let push
  let projectDir
  try {
    const input = JSON.parse(raw || '{}')
    const command = commandOf(input)
    if (command === null) process.exit(0)
    projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd()
    push = findPush(command, { cwd: startDirectory(input), projectDir })
  } catch (error) {
    // Fail closed only where a push may be at stake.
    if (!/\bpush\b/.test(raw)) process.exit(0)
    process.stderr.write(
      `pre-push-gate: couldn't read this command (${error.message}); blocking it because it may push.\n`,
    )
    process.exit(2)
  }
  if (!push) process.exit(0)
  const failure = runGate(projectDir)
  if (failure) {
    process.stderr.write(`${message(failure)}\n`)
    process.exit(2)
  }
  process.exit(0)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
