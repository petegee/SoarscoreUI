// Every story the code and the board cite must exist (CLAUDE.md "Working the
// board" step 1; engineering-rigour.md WI-3).
//
// Stories are cited by filename and work item, never by lane
// (`draw-group-size.md WI-1`), so a `git mv` between lanes breaks nothing.
// This fails on a bare `<name>.md` that is neither a story in some kanban lane
// nor another document of this repo (CLAUDE.md, tech-debt.md, a skill's
// SKILL.md, ...), and on a citation still written with its lane
// (`kanban/<lane>/<name>.md`). A path to anything else (`docs/...`,
// `SoarScore2/...`) isn't a story citation and is left alone.
//
// kanban/completed/ is not scanned: completed stories are history, written in
// the convention of their day. Only the story is checked, not that the cited
// `WI-n` exists in it.
//
// Usage: node scripts/check-kanban-citations.mjs   (exit 1 on a bad citation)

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const LANES = ['backlog', 'in-progress', 'blocked', 'completed']

/** What is scanned, relative to the repo root. */
export const SCANNED = [
  'src',
  'scripts',
  '.claude',
  '.github',
  'eslint.config.js',
  'vite.config.ts',
  'nginx.conf',
  'fly.toml',
  'Dockerfile',
  'README.md',
  'kanban/tech-debt.md',
  'kanban/deferred-decisions.md',
  'kanban/backlog',
  'kanban/in-progress',
  'kanban/blocked',
]

// Not scanned: generated code, and this check's own tests (their fixtures
// cite stories that don't exist on purpose).
const SKIPPED = ['src/api/schema.d.ts', 'scripts/check-kanban-citations.test.mjs']

// Never walked: dependencies, build output, and Claude Code's worktrees (whole
// copies of the repo, kanban/completed/ included).
const SKIPPED_DIRS = ['node_modules', 'dist', '.git', '.claude/worktrees']

// Where the repo's other markdown documents live (besides the repo root).
const DOCUMENT_DIRS = ['docs', '.claude', 'kanban']

const TOKEN = /(?<![\w./~-])[\w./~-]*[\w-]\.md\b/g
// A lane path anywhere in the token (`kanban/<lane>/<name>.md`, `../<lane>/<name>.md`),
// unless it is SoarScore2's own board.
const LANE_PATH = new RegExp(`(?:^|/)(?:${LANES.join('|')})/([\\w.-]+\\.md)$`)

/**
 * The story citations in a text, each with its line. A citation is a bare
 * `<name>.md`, or one written with its lane (`laneStyle`).
 */
export function findCitations(text) {
  const found = []
  text.split('\n').forEach((line, index) => {
    for (const match of line.matchAll(TOKEN)) {
      const token = match[0]
      const lane = token.includes('SoarScore2/') ? null : LANE_PATH.exec(token)
      if (lane) found.push({ name: lane[1], line: index + 1, token, laneStyle: true })
      else if (!token.includes('/')) found.push({ name: token, line: index + 1, token, laneStyle: false })
    }
  })
  return found
}

/**
 * Problems with the citations in `files` ({ path, text }), given the story
 * filenames in the lanes and the repo's other document names.
 */
export function checkCitations(files, { stories, documents }) {
  const problems = []
  for (const file of files) {
    for (const citation of findCitations(file.text)) {
      const where = `${file.path}:${citation.line}`
      if (citation.laneStyle) {
        problems.push(`${where}: cite \`${citation.name}\` by filename, not lane (\`${citation.token}\`)`)
      }
      if (!stories.has(citation.name) && !(documents.has(citation.name) && !citation.laneStyle)) {
        problems.push(`${where}: \`${citation.name}\` is not a story in any kanban lane`)
      }
    }
  }
  return problems
}

function walk(root, relative, out) {
  const full = path.join(root, relative)
  if (!fs.existsSync(full)) return out
  if (fs.statSync(full).isDirectory()) {
    for (const entry of fs.readdirSync(full)) {
      if (SKIPPED_DIRS.includes(entry) || SKIPPED_DIRS.includes(path.posix.join(relative, entry))) continue
      walk(root, path.posix.join(relative, entry), out)
    }
  } else {
    out.push(relative)
  }
  return out
}

/** The story filenames in every lane, and the names of the repo's other markdown documents. */
export function readBoard(root) {
  const stories = new Set()
  for (const lane of LANES) {
    const dir = path.join(root, 'kanban', lane)
    if (!fs.existsSync(dir)) continue
    for (const entry of fs.readdirSync(dir)) if (entry.endsWith('.md')) stories.add(entry)
  }
  const documents = new Set(fs.readdirSync(root).filter((entry) => entry.endsWith('.md')))
  for (const dir of DOCUMENT_DIRS) {
    for (const file of walk(root, dir, [])) {
      const inLane = LANES.some((lane) => file.startsWith(`kanban/${lane}/`))
      if (file.endsWith('.md') && !inLane) documents.add(path.posix.basename(file))
    }
  }
  return { stories, documents }
}

/** Every problem in the repo at `root`; empty when all is well. */
export function checkRepo(root) {
  const files = SCANNED.flatMap((entry) => walk(root, entry, []))
    .filter((file) => !SKIPPED.includes(file))
    .map((file) => ({ path: file, text: fs.readFileSync(path.join(root, file), 'utf8') }))
  return checkCitations(files, readBoard(root))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const problems = checkRepo(root)
  for (const problem of problems) console.error(problem)
  process.exit(problems.length ? 1 : 0)
}
