// Which programs only read. Shared by guard-soarscore2.mjs (what may run
// against SoarScore2, CLAUDE.md law 1) and reviewer-readonly.mjs (what the
// ui-reviewer agent may run). Fail closed: anything not listed here is not
// read-only.

/** Programs that read files or print, and change nothing. */
export const READ_ONLY = new Set([
  // reading and searching
  'cat',
  'head',
  'tail',
  'less',
  'more',
  'bat',
  'grep',
  'egrep',
  'fgrep',
  'rg',
  'ugrep',
  'ug',
  'ls',
  'tree',
  'find',
  'bfs',
  'fd',
  'fdfind',
  'wc',
  'sed',
  'diff',
  'cmp',
  'comm',
  'stat',
  'file',
  'jq',
  'cut',
  'tr',
  'nl',
  'column',
  'fold',
  'rev',
  'tac',
  'strings',
  'od',
  'hexdump',
  'xxd',
  'sort',
  'uniq',
  'du',
  'df',
  'md5sum',
  'sha1sum',
  'sha256sum',
  'sha512sum',
  'cksum',
  'realpath',
  'readlink',
  'basename',
  'dirname',
  // printing and testing
  'echo',
  'printf',
  'pwd',
  'true',
  'false',
  'test',
  '[',
  '[[',
  ':',
  'type',
  'which',
  'command',
  'sleep',
  'date',
  // shell state only
  'cd',
  'pushd',
  'popd',
  'export',
  'unset',
  'set',
  'declare',
  'typeset',
  'local',
  'readonly',
  'shopt',
  'read',
  'exit',
  'return',
  'wait',
])

const FIND_WRITES = new Set([
  '-delete',
  '-exec',
  '-execdir',
  '-ok',
  '-okdir',
  '-fprint',
  '-fprint0',
  '-fprintf',
  '-fls',
])
const FD_RUNS = new Set(['-x', '--exec', '-X', '--exec-batch'])

const operands = (args) => {
  const found = []
  let options = true
  for (const a of args) {
    if (options && a === '--') options = false
    else if (options && a.startsWith('-') && a !== '-') continue
    else found.push(a)
  }
  return found
}

/** Why a sed invocation could change files, or null. */
export function sedProblem(args) {
  const scripts = []
  let explicit = false
  for (let k = 0; k < args.length; k++) {
    const a = args[k]
    if (a === '--') {
      if (!explicit && args[k + 1] !== undefined) scripts.push(args[k + 1])
      break
    }
    if (a.startsWith('--in-place') || a === '--inplace') return 'sed -i edits files in place'
    if (a === '--file' || a.startsWith('--file=')) return 'sed -f runs a script file that can write files'
    if (a === '--expression') {
      scripts.push(args[++k] ?? '')
      explicit = true
    } else if (a.startsWith('--expression=')) {
      scripts.push(a.slice('--expression='.length))
      explicit = true
    } else if (a.startsWith('--')) continue
    else if (a.startsWith('-') && a.length > 1) {
      for (let c = 1; c < a.length; c++) {
        if (a[c] === 'i') return 'sed -i edits files in place'
        if (a[c] === 'f') return 'sed -f runs a script file that can write files'
        if (a[c] === 'e') {
          scripts.push(a.slice(c + 1) || (args[++k] ?? ''))
          explicit = true
          break
        }
      }
    } else if (!explicit && scripts.length === 0) scripts.push(a)
  }
  for (const script of scripts)
    if (sedScriptWrites(script)) return 'the sed script writes or runs files (w, W, e, or an s///w or s///e flag)'
  return null
}

// One sed command at a time: an optional address (or range), an optional !,
// then the command letter. w/W write files and e runs a shell command; s/// can
// do either through its flags.
const SED_ADDRESS = String.raw`(?:\d+(?:~\d+)?|\$|\/(?:\\.|[^/])*\/[IM]*)`
const SED_COMMAND = new RegExp(
  String.raw`^\s*(?:${SED_ADDRESS}(?:\s*,\s*(?:${SED_ADDRESS}|[+~]\d+))?)?\s*!?\s*([\s\S])`,
)

function sedScriptWrites(script) {
  for (const piece of script.split(/[;\n{}]/)) {
    const m = SED_COMMAND.exec(piece)
    if (!m) continue
    const letter = m[1]
    const rest = piece.slice(m[0].length)
    if (letter === 'w' || letter === 'W' || letter === 'e') return true
    if (letter === 's' && rest.length) {
      const d = rest[0]
      let k = 1
      for (let parts = 0; k < rest.length && parts < 2; k++) {
        if (rest[k] === '\\') k++
        else if (rest[k] === d) parts++
      }
      if (/[we]/.test(rest.slice(k).split(/\s/)[0])) return true
    }
  }
  return false
}

/**
 * Why a command (from shell.mjs's walk) isn't read-only, or null when it is.
 * Redirections are the caller's to judge.
 */
export function readOnlyProblem(run) {
  if (run.structural || !run.program) return null
  const { program } = run
  const args = run.argv.slice(1)
  if (!READ_ONLY.has(program)) return `${program} isn't a read-only program`
  switch (program) {
    case 'find':
    case 'bfs': {
      const flag = args.find((a) => FIND_WRITES.has(a))
      return flag ? `${program} ${flag} can change files or run commands` : null
    }
    case 'fd':
    case 'fdfind': {
      const flag = args.find((a) => FD_RUNS.has(a) || a.startsWith('--exec'))
      return flag ? `${program} ${flag} runs commands` : null
    }
    case 'sed':
      return sedProblem(args)
    case 'rg':
      return args.some((a) => a === '--pre' || a.startsWith('--pre=')) ? 'rg --pre runs a command on each file' : null
    case 'sort':
      return args.some((a) => a === '-o' || a.startsWith('--output') || /^-[^-]*o/.test(a))
        ? 'sort -o writes a file'
        : null
    case 'tree':
      return args.includes('-o') ? 'tree -o writes a file' : null
    case 'file':
      return args.some((a) => a === '-C' || a === '--compile') ? 'file -C writes a compiled magic file' : null
    case 'uniq':
    case 'xxd':
      return operands(args).length > 1 ? `${program} with an output file writes it` : null
    case 'less':
    case 'more':
      return null
    default:
      return null
  }
}
