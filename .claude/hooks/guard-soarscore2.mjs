#!/usr/bin/env node
// PreToolUse hook for CLAUDE.md law 1: never edit the SoarScore2 repo.
//
// The Edit deny rule in .claude/settings.json stops the file tools. This stops
// shell commands. When a command, or the directory it runs in, reaches into
// ~/Source/SoarScore2, the whole command line must be read-only (cat, grep, rg,
// ls, find without -delete/-exec, sed without -i, ...), apart from the
// README's engine build with its output outside the tree. Anything else, git
// and `graphify update` included, is blocked with exit code 2 and a message
// saying what to do instead. Commands that never reach SoarScore2 pass
// untouched.
//
// Tests: guard-soarscore2.test.mjs (npm test).

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { readOnlyProblem } from './lib/readonly.mjs'
import { commandOf, parse, readStdin, startDirectory, walk, writesFile } from './lib/shell.mjs'

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Where SoarScore2 lives: under this user's home, and the owner's literal path. */
export function engineDirectories(home = os.homedir()) {
  return [...new Set([path.join(home, 'Source', 'SoarScore2'), '/home/pete/Source/SoarScore2'])]
}

function engine(home = os.homedir()) {
  const dirs = engineDirectories(home).map((d) => d.toLowerCase())
  // The path written out in any of its usual spellings, anywhere in a word or
  // a here-document: catches paths inside quoted scripts (python -c, bash -c).
  const mention = new RegExp(String.raw`(?:~|\$\{?HOME\}?|${escape(home)}|/home/pete)/source/soarscore2(?![\w.-])`, 'i')
  const inside = (p) => {
    const lower = path.resolve(p).toLowerCase()
    return dirs.some((d) => lower === d || lower.startsWith(`${d}/`))
  }
  const insideReal = (p) => {
    if (inside(p)) return true
    try {
      return inside(fs.realpathSync(p))
    } catch {
      try {
        return inside(path.join(fs.realpathSync(path.dirname(p)), path.basename(p)))
      } catch {
        return false
      }
    }
  }
  // A glob that could expand to SoarScore2 or something in it (~/Source/*).
  const globReaches = (p) => {
    const parts = path.resolve(p).split('/').filter(Boolean)
    return engineDirectories(home).some((d) => {
      const target = d.split('/').filter(Boolean)
      if (parts.length < target.length) return false
      return target.every((segment, k) => {
        const glob = parts[k]
          .split('')
          .map((c) => (c === '*' ? '.*' : c === '?' ? '.' : escape(c)))
          .join('')
          .replace(/\\\[/g, '[')
          .replace(/\\\]/g, ']')
        try {
          return new RegExp(`^${glob}$`, 'i').test(segment)
        } catch {
          return true
        }
      })
    })
  }
  return { mention, inside, insideReal, globReaches }
}

/** {a,b} alternatives of a word, one level deep (enough for paths). */
function braceAlternatives(value) {
  const m = /^(.*?)\{([^{}]*,[^{}]*)\}(.*)$/s.exec(value)
  if (!m) return [value]
  return m[2]
    .split(',')
    .flatMap((alt) => braceAlternatives(`${m[1]}${alt}${m[3]}`))
    .slice(0, 64)
}

function makeJudge(home) {
  const e = engine(home)

  /** Whether a word, read as a path from `cwd`, names something in SoarScore2. */
  const pathTouches = (value, { dynamic, glob }, cwd) => {
    if (e.mention.test(value)) return true
    const candidates = [value]
    const eq = value.indexOf('=')
    if (eq > 0) candidates.push(value.slice(eq + 1).replace(/^~(?=\/|$)/, home))
    for (const candidate of candidates.flatMap(braceAlternatives)) {
      if (dynamic || (cwd === null && !path.isAbsolute(candidate))) {
        if (/soarscore2/i.test(candidate)) return true
        continue
      }
      const resolved = path.resolve(cwd ?? '/', candidate)
      if (glob ? e.globReaches(resolved) || e.inside(resolved) : e.insideReal(resolved)) return true
    }
    return false
  }

  /** Whether the shell runs this command from inside SoarScore2. */
  const runsInside = (run) =>
    run.cwd !== null ? e.inside(run.cwd) : run.lastKnownCwd !== null && e.inside(run.lastKnownCwd)

  /** Why one command reaches SoarScore2, or null. */
  const reach = (run) => {
    if (run.program && !['cd', 'pushd', 'popd'].includes(run.program) && runsInside(run)) return 'cwd'
    for (const w of run.words) {
      if (e.mention.test(w.raw)) return 'path'
      // A program named without a slash is looked up on PATH, not in the cwd.
      if (w === run.args[0] && !w.value.includes('/')) continue
      if (pathTouches(w.value, w, run.cwd)) return 'path'
    }
    for (const a of run.assignments) if (e.mention.test(a.value)) return 'path'
    for (const r of run.redirects) {
      if (r.body !== null && e.mention.test(r.body)) return 'path'
      if (r.op === '<<<') {
        if (e.mention.test(r.target) || e.mention.test(r.raw)) return 'path'
      } else if (!(r.op === '<<' || r.op === '<<-') && pathTouches(r.target, r, run.cwd)) return 'path'
    }
    return null
  }

  /** Whether a path we're about to write is (or may be) in SoarScore2. */
  const writeProblem = (target, flags, cwd) => {
    if (flags.dynamic) return `can't tell where \`${target}\` points`
    return pathTouches(target, flags, cwd) ? `writes \`${target}\` inside SoarScore2` : null
  }

  /** Why a command may not run in a command line that reaches SoarScore2, or null. */
  const problem = (run) => {
    if (run.program === 'git') return 'git is never run against SoarScore2'
    if (run.program === 'graphify') return '`graphify` (graphify update included) writes into the repo it runs in'
    if (run.program === 'tee') {
      for (const arg of run.args.slice(1)) {
        if (arg.value.startsWith('-')) continue
        const p = writeProblem(arg.value, arg, run.cwd)
        if (p) return `tee ${p}`
      }
      return null
    }
    if (run.program === 'dotnet') return dotnetBuildProblem(run)
    return readOnlyProblem(run)
  }

  const dotnetBuildProblem = (run) => {
    const args = run.args.slice(1)
    if (args[0]?.value !== 'build') return `\`dotnet ${args[0]?.value ?? ''}\` isn't the README's engine build`
    let artifacts = null
    for (let k = 1; k < args.length; k++) {
      const a = args[k].value
      const value =
        a === '--artifacts-path'
          ? args[k + 1]
          : a.startsWith('--artifacts-path=')
            ? { ...args[k], value: a.slice(17) }
            : null
      if (value) artifacts = value
      const output = ['-o', '--output'].includes(a)
        ? args[k + 1]
        : a.startsWith('--output=')
          ? { ...args[k], value: a.slice(9) }
          : null
      if (output) {
        const p = writeProblem(output.value, output, run.cwd)
        if (p) return `dotnet build --output ${p}`
      }
    }
    if (!artifacts) return 'dotnet build without --artifacts-path writes bin/ and obj/ into SoarScore2'
    if (artifacts.dynamic) {
      return `can't tell where --artifacts-path \`${artifacts.value}\` points: set the variable in the same command (ENGINE="$HOME/.cache/soarscore-engine"; dotnet build …) or pass the path itself`
    }
    return pathTouches(artifacts.value, artifacts, run.cwd) ? '--artifacts-path is inside SoarScore2' : null
  }

  return { reach, problem, writeProblem, inside: e.inside }
}

const show = (run) => {
  const text = run.argv.length ? run.argv.join(' ') : run.words.map((w) => w.raw).join(' ')
  return text.length > 80 ? `${text.slice(0, 77)}...` : text
}

/**
 * Judges one command line. Returns null when it may run, else what's wrong
 * with it (`problems`) and whether the shell starts out in SoarScore2.
 */
export function judge(command, { cwd = process.cwd(), home = os.homedir() } = {}) {
  const { reach, problem, writeProblem, inside } = makeJudge(home)
  const runs = walk(parse(command), { cwd, vars: [['HOME', home]] })
  const reasons = runs.map(reach)
  if (!reasons.some(Boolean)) return null

  // Fail closed: once anything reaches SoarScore2, every part of the command
  // line must be read-only, since pipes, loops and substitutions can carry
  // its paths to commands that never name them.
  const problems = []
  for (const run of runs) {
    const p = problem(run)
    if (p) problems.push(`\`${show(run)}\`: ${p}`)
    for (const r of run.redirects) {
      if (!writesFile(r) || r.target === '/dev/null') continue
      const w = writeProblem(r.target, r, run.cwd)
      if (w) problems.push(`\`${r.op} ${r.raw}\`: ${w}`)
    }
  }
  if (!problems.length) return null
  return { problems: [...new Set(problems)], fromInside: inside(cwd) }
}

export function message(verdict) {
  const lines = [
    'Blocked by CLAUDE.md law 1: never edit the SoarScore2 repo (~/Source/SoarScore2).',
    'This command reaches into SoarScore2, so every part of it must be read-only:',
    ...verdict.problems.map((p) => `- ${p}`),
    '',
    'Instead:',
    '- To read the engine, use the Read, Grep and Glob tools (or read-only cat, grep, rg, ls, find, sed -n, diff or jq, with nothing else in the same command).',
    '- For an engine change, write an `ss_<what>.md` story in kanban/blocked/ with a "Hand-over to SoarScore2" section; the owner takes it to SoarScore2.',
    '- To build the engine, run the README\'s build as its own command: ENGINE="$HOME/.cache/soarscore-engine"; dotnet build ~/Source/SoarScore2/src/Soarscore.Api/Soarscore.Api.csproj --artifacts-path "$ENGINE"',
  ]
  if (verdict.fromInside) {
    lines.push('- The shell is sitting in SoarScore2. Run `cd "$CLAUDE_PROJECT_DIR"` on its own first.')
  }
  return lines.join('\n')
}

async function main() {
  const raw = await readStdin()
  let verdict
  try {
    const input = JSON.parse(raw || '{}')
    const command = commandOf(input)
    if (command === null) process.exit(0)
    verdict = judge(command, { cwd: startDirectory(input) })
  } catch (error) {
    // Fail closed only where law 1 is at stake.
    if (!/soarscore2/i.test(raw)) process.exit(0)
    process.stderr.write(
      `guard-soarscore2: couldn't read this command (${error.message}); blocking it because it mentions SoarScore2 (law 1).\n`,
    )
    process.exit(2)
  }
  if (verdict) {
    process.stderr.write(`${message(verdict)}\n`)
    process.exit(2)
  }
  process.exit(0)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
