#!/usr/bin/env node
// PreToolUse hook for the ui-reviewer agent (.claude/agents/ui-reviewer.md):
// its Bash may only read. It allows the read-only programs in
// lib/readonly.mjs, git's reading subcommands (diff, log, show, status, ...)
// and `npm run lint`; it blocks everything else, and any redirection into a
// file, with exit code 2.
//
// Tests: reviewer-readonly.test.mjs (npm test).

import { pathToFileURL } from 'node:url'
import { readOnlyProblem } from './lib/readonly.mjs'
import { commandOf, gitCommand, parse, readStdin, startDirectory, walk, writesFile } from './lib/shell.mjs'

const GIT_READS = new Set([
  'diff',
  'log',
  'show',
  'status',
  'ls-files',
  'ls-tree',
  'rev-parse',
  'rev-list',
  'merge-base',
  'blame',
  'cat-file',
  'shortlog',
  'describe',
  'grep',
  'name-rev',
  'diff-tree',
  'diff-files',
  'diff-index',
  'for-each-ref',
  'show-ref',
  'check-ignore',
  'check-attr',
  'count-objects',
  'version',
  'help',
])
const GIT_BRANCH_LISTS = new Set([
  '-a',
  '--all',
  '-r',
  '--remotes',
  '-v',
  '-vv',
  '--verbose',
  '--list',
  '--show-current',
  '--no-color',
])

function gitProblem(argv) {
  const git = gitCommand(argv)
  if (git.configs.length) return 'git -c can set a pager or tool that runs commands'
  const { subcommand, args } = git
  if (subcommand === 'branch') {
    return args.every((a) => GIT_BRANCH_LISTS.has(a)) ? null : 'only listing branches is read-only'
  }
  if (subcommand === 'stash')
    return ['list', 'show'].includes(args[0]) ? null : 'only `git stash list` and `git stash show` are read-only'
  if (!GIT_READS.has(subcommand)) return `\`git ${subcommand ?? ''}\` isn't a reading subcommand`
  const flag = args.find((a) => a === '--output' || a.startsWith('--output=') || a === '--ext-diff')
  return flag ? `git ${subcommand} ${flag} writes a file or runs a tool` : null
}

/** Why a command line isn't read-only, or null. */
export function problems(command, cwd) {
  const found = []
  for (const run of walk(parse(command), { cwd })) {
    let p
    if (run.program === 'git') p = gitProblem(run.argv)
    else if (run.program === 'npm')
      p = run.argv.slice(1).join(' ') === 'run lint' ? null : 'of npm, only `npm run lint`'
    else p = readOnlyProblem(run)
    if (p) found.push(`\`${run.argv.join(' ')}\`: ${p}`)
    for (const r of run.redirects) {
      if (writesFile(r) && r.target !== '/dev/null') found.push(`\`${r.op} ${r.raw}\`: writes a file`)
    }
  }
  return found
}

async function main() {
  const raw = await readStdin()
  let found
  try {
    const input = JSON.parse(raw || '{}')
    const command = commandOf(input)
    if (command === null) process.exit(0)
    found = problems(command, startDirectory(input))
  } catch (error) {
    found = [`couldn't read the command (${error.message})`]
  }
  if (found.length) {
    process.stderr.write(
      [
        'Blocked: the ui-reviewer agent only reads (Read, Grep, Glob, and read-only Bash).',
        ...found.map((p) => `- ${p}`),
        'Report the finding instead of acting on it.',
      ].join('\n') + '\n',
    )
    process.exit(2)
  }
  process.exit(0)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
