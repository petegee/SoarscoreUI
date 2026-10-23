// A small, dependency-free reader for the shell commands Claude Code runs,
// shared by this project's PreToolUse hooks (.claude/settings.json and the
// ui-reviewer agent).
//
// It is not a shell. It splits a command line into simple commands across
// &&, ||, ;, |, &, newlines, ( subshells ), $( ), backticks and <( ) process
// substitution, removes quoting, keeps redirections and here-documents apart,
// and expands only the variables the same command line assigns (plus HOME).
// Where it can't know something it says so (`dynamic`, an unknown `cwd`), so
// a caller can fail closed.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const LITERAL_DOLLAR = '\u0001' // a $ that was quoted: never expanded
const SUBSTITUTION = '\u0002' // where a $( ), backtick or $(( )) sat in a word

const literal = (text) => text.replaceAll('$', LITERAL_DOLLAR)

/** Parses a command line into a flat list of commands and subshell markers. */
export function parse(src) {
  return parseList(String(src ?? ''), 0, false).items
}

function parseList(src, start, inParens) {
  const items = []
  const heredocs = []
  let i = start
  let depth = 0
  let cmd = { words: [], redirects: [], sep: null }
  let word = null
  let redirect = null

  const startWord = () => (word ??= { text: '', glob: false, quoted: false, substitutions: [] })
  const endWord = () => {
    if (!word) return
    if (redirect) {
      redirect.target = word
      if (redirect.op === '<<' || redirect.op === '<<-') heredocs.push(redirect)
      cmd.redirects.push(redirect)
      redirect = null
    } else cmd.words.push(word)
    word = null
  }
  const endCommand = (sep) => {
    endWord()
    if (redirect) cmd.redirects.push(redirect)
    redirect = null
    if (cmd.words.length || cmd.redirects.length) items.push({ kind: 'command', ...cmd, sep })
    cmd = { words: [], redirects: [], sep: null }
  }
  const substitute = (inner) => {
    startWord()
    word.substitutions.push(inner)
    word.text += SUBSTITUTION
  }
  const commandSubstitution = (from) => {
    const inner = parseList(src, from, true)
    substitute(inner.items)
    return inner.end
  }

  const readHeredocBodies = () => {
    for (const r of heredocs.splice(0)) {
      const delimiter = r.target.text.replaceAll(LITERAL_DOLLAR, '$')
      const lines = []
      while (i < src.length) {
        const newline = src.indexOf('\n', i)
        const end = newline < 0 ? src.length : newline
        let line = src.slice(i, end)
        i = end + 1
        if (r.op === '<<-') line = line.replace(/^\t+/, '')
        if (line === delimiter) break
        lines.push(line)
      }
      r.body = lines.join('\n')
      r.expand = !r.target.quoted
      r.substitutions = r.expand ? substitutionsIn(r.body) : []
    }
  }

  const readDollar = (j) => {
    const next = src[j + 1]
    if (next === '(' && src[j + 2] === '(') {
      let k = j + 3
      for (let d = 2; k < src.length && d > 0; k++) d += src[k] === '(' ? 1 : src[k] === ')' ? -1 : 0
      word.text += SUBSTITUTION
      return k
    }
    if (next === '(') return commandSubstitution(j + 2)
    if (next === '{') {
      let k = j + 2
      for (let d = 1; k < src.length && d > 0; k++) d += src[k] === '{' ? 1 : src[k] === '}' ? -1 : 0
      word.text += src.slice(j, k)
      return k
    }
    if (next === "'") {
      let k = j + 2
      let text = ''
      while (k < src.length && src[k] !== "'") {
        if (src[k] === '\\' && k + 1 < src.length) {
          text += src[k + 1] === "'" ? "'" : src.slice(k, k + 2)
          k += 2
        } else text += src[k++]
      }
      word.quoted = true
      word.text += literal(text)
      return k + 1
    }
    if (next === '"') {
      word.quoted = true
      return readDoubleQuoted(j + 2)
    }
    word.text += '$'
    return j + 1
  }

  const readBackticks = (j) => {
    let k = j
    let inner = ''
    while (k < src.length && src[k] !== '`') {
      if (src[k] === '\\' && k + 1 < src.length) {
        inner += src[k + 1]
        k += 2
      } else inner += src[k++]
    }
    substitute(parse(inner))
    return k + 1
  }

  const readDoubleQuoted = (j) => {
    while (j < src.length && src[j] !== '"') {
      const c = src[j]
      if (c === '\\' && j + 1 < src.length) {
        const next = src[j + 1]
        if (next === '\n') j += 2
        else if ('$`"\\'.includes(next)) {
          word.text += literal(next)
          j += 2
        } else {
          word.text += '\\'
          j++
        }
      } else if (c === '`') j = readBackticks(j + 1)
      else if (c === '$') j = readDollar(j)
      else {
        word.text += c
        j++
      }
    }
    return j + 1
  }

  while (i < src.length) {
    const c = src[i]
    if (c === ' ' || c === '\t' || c === '\r') {
      endWord()
      i++
    } else if (c === '\n') {
      endCommand('\n')
      i++
      readHeredocBodies()
    } else if (c === '#' && !word) {
      while (i < src.length && src[i] !== '\n') i++
    } else if (c === '\\') {
      if (src[i + 1] !== '\n') {
        startWord()
        word.quoted = true
        word.text += literal(src[i + 1] ?? '')
      }
      i += 2
    } else if (c === "'") {
      startWord()
      word.quoted = true
      const close = src.indexOf("'", i + 1)
      const end = close < 0 ? src.length : close
      word.text += literal(src.slice(i + 1, end))
      i = end + 1
    } else if (c === '"') {
      startWord()
      word.quoted = true
      i = readDoubleQuoted(i + 1)
    } else if (c === '`') {
      startWord()
      i = readBackticks(i + 1)
    } else if (c === '$') {
      startWord()
      i = readDollar(i)
    } else if ((c === '<' || c === '>') && src[i + 1] === '(') {
      i = commandSubstitution(i + 2)
    } else if (c === '<' || c === '>') {
      let fd = null
      if (word && !word.quoted && !word.substitutions.length && /^\d+$/.test(word.text)) {
        fd = word.text
        word = null
      } else endWord()
      if (redirect) cmd.redirects.push(redirect)
      const op = ['<<<', '<<-', '<<', '<>', '<&', '>>', '>|', '>&', '<', '>'].find((o) => src.startsWith(o, i))
      i += op.length
      redirect = { op, fd, target: null }
    } else if (c === '&') {
      if (src[i + 1] === '&') {
        endCommand('&&')
        i += 2
      } else if (src[i + 1] === '>') {
        endWord()
        if (redirect) cmd.redirects.push(redirect)
        const op = src[i + 2] === '>' ? '&>>' : '&>'
        i += op.length
        redirect = { op, fd: '&', target: null }
      } else {
        endCommand('&')
        i++
      }
    } else if (c === '|') {
      if (src[i + 1] === '|') {
        endCommand('||')
        i += 2
      } else {
        endCommand('|')
        i += src[i + 1] === '&' ? 2 : 1
      }
    } else if (c === ';') {
      endCommand(';')
      i += src[i + 1] === ';' || src[i + 1] === '&' ? 2 : 1
    } else if (c === '(') {
      endCommand(null)
      items.push({ kind: 'open' })
      depth++
      i++
    } else if (c === ')') {
      if (depth === 0 && inParens) {
        endCommand(null)
        return { items, end: i + 1 }
      }
      endCommand(')')
      if (depth > 0) {
        items.push({ kind: 'close' })
        depth--
      }
      i++
    } else {
      startWord()
      if (c === '*' || c === '?' || c === '[') word.glob = true
      word.text += c
      i++
    }
  }
  endCommand(null)
  return { items, end: i }
}

/** The $( ) and backtick substitutions in an unquoted here-document's body. */
function substitutionsIn(text) {
  const found = []
  for (let k = 0; k < text.length; k++) {
    if (text[k] === '\\') k++
    else if (text[k] === '$' && text[k + 1] === '(' && text[k + 2] !== '(') {
      const inner = parseList(text, k + 2, true)
      found.push(inner.items)
      k = inner.end - 1
    } else if (text[k] === '`') {
      const close = text.indexOf('`', k + 1)
      const end = close < 0 ? text.length : close
      found.push(parse(text.slice(k + 1, end)))
      k = end
    }
  }
  return found
}

/**
 * A word's text with the variables we know expanded and a leading ~ made the
 * home directory. `dynamic` means part of it can't be known here (an unknown
 * variable, a substitution, a positional parameter).
 */
export function expandText(text, vars) {
  let dynamic = text.includes(SUBSTITUTION)
  let value = text.replace(/\$(?:\{([A-Za-z_]\w*)\}|([A-Za-z_]\w*)|\{[^}]*\}|[0-9@*#?$!-])/g, (match, braced, bare) => {
    const name = braced ?? bare
    if (name !== undefined && vars.has(name)) return vars.get(name)
    dynamic = true
    return match
  })
  value = value.replaceAll(SUBSTITUTION, '').replaceAll(LITERAL_DOLLAR, '$')
  return { value: expandTilde(value, vars), dynamic }
}

export function expandTilde(value, vars) {
  const home = vars?.get('HOME') ?? os.homedir()
  return value === '~' || value.startsWith('~/') ? home + value.slice(1) : value
}

/** The text a word was written as, quotes removed and nothing expanded. */
export const rawText = (text) => text.replaceAll(SUBSTITUTION, '$(…)').replaceAll(LITERAL_DOLLAR, '$')

const LEADING_KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'do', 'while', 'until', '!', '{', 'time'])
const CLOSING_KEYWORDS = new Set(['fi', 'done', 'esac', '}', 'then', 'do', 'else'])
const STRUCTURE = new Set(['for', 'select', 'case', 'function'])
const ASSIGNMENT = /^([A-Za-z_]\w*)\+?=([\s\S]*)$/

/**
 * Walks parsed commands in order, tracking the working directory (cd, pushd,
 * subshells) and the variables the command line assigns. Returns one record
 * per simple command, substitutions included (marked `nested`).
 *
 * `cwd` is a path, or null when it can't be known; `lastKnownCwd` is where the
 * shell was before it became unknown.
 */
export function walk(items, context = {}) {
  const runs = []
  const stack = []
  let cwd = context.cwd ?? null
  let lastKnownCwd = context.lastKnownCwd ?? cwd
  let vars = new Map(context.vars ?? [])
  if (!vars.has('HOME')) vars.set('HOME', os.homedir())
  let previousSep = null

  const nested = (inner) => {
    for (const run of walk(inner, { cwd, lastKnownCwd, vars })) runs.push({ ...run, nested: true })
  }

  for (const item of items) {
    if (item.kind === 'open') {
      stack.push({ cwd, lastKnownCwd, vars })
      vars = new Map(vars)
      previousSep = null
      continue
    }
    if (item.kind === 'close') {
      const outer = stack.pop()
      if (outer) ({ cwd, lastKnownCwd, vars } = outer)
      continue
    }

    for (const w of item.words) w.substitutions.forEach(nested)
    for (const r of item.redirects) {
      r.target?.substitutions.forEach(nested)
      r.substitutions?.forEach(nested)
    }

    const run = describe(item, cwd, lastKnownCwd, vars)
    run.piped = item.sep === '|' || previousSep === '|'
    runs.push(run)
    previousSep = item.sep

    // What the command does to this shell, when it runs in this shell.
    if (run.piped || item.sep === '&') continue
    if (!run.program) for (const a of run.assignments) a.dynamic ? vars.delete(a.name) : vars.set(a.name, a.value)
    if (['export', 'declare', 'typeset', 'local', 'readonly'].includes(run.program)) {
      for (const arg of run.argv.slice(1)) {
        const m = ASSIGNMENT.exec(arg)
        if (m) vars.set(m[1], expandTilde(m[2], vars))
      }
    }
    if (run.program === 'unset') for (const name of run.argv.slice(1)) vars.delete(name)
    if (run.program === 'cd' || run.program === 'pushd' || run.program === 'popd') {
      const next = changeDirectory(run, cwd, vars, item.sep)
      if (next === null && cwd !== null) lastKnownCwd = cwd
      if (next !== null) lastKnownCwd = next
      cwd = next
    }
  }
  return runs
}

function changeDirectory(run, cwd, vars, sep) {
  if (run.program === 'popd') return null
  let args = run.args.slice(1)
  while (args.length && /^-[LPe@]+$/.test(args[0].value)) args = args.slice(1)
  if (args[0]?.value === '--') args = args.slice(1)
  if (args.length === 0) return vars.get('HOME') ?? os.homedir()
  const [target] = args
  if (target.dynamic || target.value === '-' || /^[+-]\d+$/.test(target.value)) return null
  if (cwd === null && !path.isAbsolute(target.value)) return null
  const next = path.resolve(cwd ?? '/', target.value)
  // After `cd x &&` the rest runs only if the cd worked. After `cd x;` it runs
  // either way, and a cd to a directory that isn't there leaves the shell put.
  return sep === '&&' || fs.existsSync(next) ? next : cwd
}

/** One simple command: its program once keywords, assignments and wrappers are set aside. */
function describe(item, cwd, lastKnownCwd, vars) {
  const words = item.words.map((w) => ({
    ...expandText(w.text, vars),
    raw: rawText(w.text),
    quoted: w.quoted,
    glob: w.glob,
  }))
  const assignments = []
  let k = 0
  while (k < words.length) {
    const w = words[k]
    if (!w.quoted && LEADING_KEYWORDS.has(w.value)) {
      k++
      if (w.value === 'time') while (words[k]?.value.startsWith('-')) k++
      continue
    }
    const m = ASSIGNMENT.exec(w.raw)
    if (m && !w.raw.startsWith('=')) {
      const value = expandText(item.words[k].text.slice(item.words[k].text.indexOf('=') + 1), vars)
      assignments.push({ name: m[1], value: value.value, dynamic: value.dynamic })
      k++
      continue
    }
    break
  }

  let args = words.slice(k)
  let structural = false
  if (
    args.length &&
    !args[0].quoted &&
    (STRUCTURE.has(args[0].value) || (args.length === 1 && CLOSING_KEYWORDS.has(args[0].value)))
  ) {
    structural = true
  }

  let runCwd = cwd
  for (let changed = !structural; changed && args.length;) {
    changed = false
    const name = path.basename(args[0].value)
    let n = 1
    if (name === 'env') {
      while (n < args.length) {
        const a = args[n].value
        if (a === '-C' || a === '--chdir') {
          runCwd = args[n + 1] && !args[n + 1].dynamic ? path.resolve(runCwd ?? '/', args[n + 1].value) : null
          n += 2
        } else if (a.startsWith('--chdir=')) {
          runCwd = path.resolve(runCwd ?? '/', a.slice('--chdir='.length))
          n++
        } else if (a === '-u' || a === '--unset') n += 2
        else if (a === '-S' || a.startsWith('--split-string')) {
          n = -1 // the command is inside a string: leave env as the program
          break
        } else if (a.startsWith('-') || ASSIGNMENT.test(a)) n++
        else break
      }
    } else if (name === 'command' || name === 'builtin') {
      if (['-v', '-V'].includes(args[1]?.value)) n = -1
      else while (args[n]?.value === '-p') n++
    } else if (name === 'nice') {
      while (n < args.length && args[n].value.startsWith('-')) n += args[n].value === '-n' ? 2 : 1
    } else if (name === 'timeout') {
      while (n < args.length && args[n].value.startsWith('-'))
        n += ['-s', '-k', '--signal', '--kill-after'].includes(args[n].value) ? 2 : 1
      n++ // the duration
    } else if (name === 'stdbuf') {
      while (n < args.length && args[n].value.startsWith('-')) n += /^-[ioe]$/.test(args[n].value) ? 2 : 1
    } else if (name === 'time') {
      while (n < args.length && args[n].value.startsWith('-')) n++
    } else if (name !== 'nohup' && name !== 'exec') n = -1
    if (n > 0 && n < args.length) {
      args = args.slice(n)
      changed = true
    } else if (n > 0 && name === 'exec') args = []
  }

  return {
    program: structural || !args.length ? null : path.basename(args[0].value),
    argv: args.map((a) => a.value),
    args,
    words,
    assignments,
    redirects: item.redirects.map((r) => {
      const target = r.target ? expandText(r.target.text, vars) : { value: '', dynamic: true }
      return {
        op: r.op,
        fd: r.fd,
        target: target.value,
        raw: r.target ? rawText(r.target.text) : '',
        dynamic: target.dynamic,
        glob: r.target?.glob ?? false,
        body: r.body ?? null,
      }
    }),
    structural,
    cwd: runCwd,
    lastKnownCwd: runCwd ?? lastKnownCwd,
    sep: item.sep,
    nested: false,
  }
}

/** Parses and walks a command line in one go. */
export function commandsOf(command, cwd) {
  return walk(parse(command), { cwd })
}

/** Redirections that write a file (not a here-document, not an fd duplication). */
export function writesFile(redirect) {
  if (['>', '>>', '>|', '&>', '&>>', '<>'].includes(redirect.op)) return true
  return redirect.op === '>&' && !/^(\d+|-)$/.test(redirect.target)
}

/** Git's subcommand and the directories it was pointed at with -C. */
export function gitCommand(argv) {
  const dirs = []
  const configs = []
  let k = 1
  while (k < argv.length && argv[k].startsWith('-')) {
    const a = argv[k]
    if (a === '-C') dirs.push(argv[++k] ?? '')
    else if (a === '-c' || a === '--config-env') configs.push(argv[++k] ?? '')
    else if (['--git-dir', '--work-tree', '--namespace', '--super-prefix', '--exec-path', '--list-cmds'].includes(a))
      k++
    else if (a.startsWith('--config-env=')) configs.push(a)
    k++
  }
  return { subcommand: argv[k] ?? null, args: argv.slice(k + 1), dirs, configs }
}

/** Reads all of stdin as text. */
export async function readStdin() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

/** Reads the hook's JSON from stdin. */
export async function readHookInput() {
  return JSON.parse((await readStdin()) || '{}')
}

/** The shell command a tool call runs, from Bash, Monitor or the terminal tool. */
export function commandOf(input) {
  const command = input?.tool_input?.command
  return typeof command === 'string' ? command : null
}

/** Where that command starts: the terminal tool's own cwd, else the session's. */
export function startDirectory(input) {
  const base = typeof input?.cwd === 'string' ? input.cwd : process.cwd()
  const own = input?.tool_input?.cwd
  return typeof own === 'string' && own ? path.resolve(base, expandTilde(own)) : base
}
