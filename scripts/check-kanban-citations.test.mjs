// check-kanban-citations.mjs: every cited story exists, cited by filename.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkCitations, checkRepo, findCitations, readBoard } from './check-kanban-citations.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const BOARD = {
  stories: new Set(['draw-group-size.md', 'ss_engine-prerequisites.md']),
  documents: new Set(['CLAUDE.md', 'tech-debt.md']),
}
const check = (text) => checkCitations([{ path: 'src/x.ts', text }], BOARD)

describe('findCitations', () => {
  it('finds a bare filename with its line', () => {
    expect(findCitations('one\n// (draw-group-size.md WI-1)')).toEqual([
      { name: 'draw-group-size.md', line: 2, token: 'draw-group-size.md', laneStyle: false },
    ])
  })

  it.each([
    'kanban/completed/draw-group-size.md',
    'completed/draw-group-size.md',
    'kanban/blocked/draw-group-size.md',
    '../kanban/in-progress/draw-group-size.md',
    './backlog/draw-group-size.md',
  ])(
    'marks a citation written with its lane: %s',
    (token) => {
      expect(findCitations(`see \`${token}\``)).toEqual([{ name: 'draw-group-size.md', line: 1, token, laneStyle: true }])
    },
  )

  it.each([
    'docs/architecture.md',
    'SoarScore2/kanban/completed/some-plan.md',
    '~/Source/SoarScore2/docs/users.md',
    '/tmp/engine-readme.md',
    'kanban/<lane>/<name>.md',
    'ss_<what>.md',
    '*.md',
  ])('ignores a path or placeholder that is not a story citation: %s', (token) => {
    expect(findCitations(`see ${token} here`)).toEqual([])
  })
})

describe('checkCitations', () => {
  it('passes a cited story and the repo’s own documents', () => {
    expect(check('(draw-group-size.md WI-1), ss_engine-prerequisites.md, CLAUDE.md, `tech-debt.md`')).toEqual([])
  })

  it('fails on a story that is in no lane', () => {
    expect(check('\n// (no-such-story.md WI-2)')).toEqual(['src/x.ts:2: `no-such-story.md` is not a story in any kanban lane'])
  })

  it('fails on a citation written with its lane, even when the story exists', () => {
    expect(check('kanban/in-progress/draw-group-size.md WI-1')).toEqual([
      'src/x.ts:1: cite `draw-group-size.md` by filename, not lane (`kanban/in-progress/draw-group-size.md`)',
    ])
  })

  it('does not take a lane path to a document as a document', () => {
    expect(check('completed/CLAUDE.md')).toHaveLength(2)
  })
})

describe('checkRepo', () => {
  it('reads stories from every lane and documents from elsewhere', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citations-'))
    try {
      const write = (file, text = '') => {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
        fs.writeFileSync(path.join(root, file), text)
      }
      write('CLAUDE.md')
      write('docs/architecture.md')
      write('kanban/tech-debt.md', 'Raised by `old-story.md`.')
      write('kanban/completed/old-story.md', 'History cites `kanban/backlog/gone.md`, and is not scanned.')
      write('kanban/backlog/next.md', 'Follows `old-story.md` WI-2.')
      write('src/a.ts', '// (next.md WI-1; docs/architecture.md; CLAUDE.md)\n// (missing.md)')
      write('.claude/worktrees/copy/kanban/completed/old-story.md', 'A worktree copy cites `kanban/backlog/gone.md`.')
      write('.claude/worktrees/copy/src/a.ts', '// (also-missing.md)')
      write('nginx.conf', '# (next.md WI-3)')

      const board = readBoard(root)
      expect([...board.stories].sort()).toEqual(['next.md', 'old-story.md'])
      expect(board.documents.has('architecture.md')).toBe(true)
      expect(board.documents.has('tech-debt.md')).toBe(true)
      expect(checkRepo(root)).toEqual(['src/a.ts:2: `missing.md` is not a story in any kanban lane'])
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it('finds no bad citation in this repo', () => {
    expect(checkRepo(ROOT)).toEqual([])
  })
})
