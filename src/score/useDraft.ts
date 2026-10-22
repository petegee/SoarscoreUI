// The pilot's draft as React state, written through to local storage on
// every change (kanban/in-progress/score-capture.md WI-7). It is kept for the
// signed-in person alone (src/drafts/store.ts).

import { useCallback, useRef, useState } from 'react'
import { clearDraft, loadDraft, saveDraft, type Draft } from './draft'

/** Whether a draft holds anything worth keeping: typed values, save progress or a correction. */
export function hasContent(draft: Draft): boolean {
  const typed = draft.rows.some((row) => Object.values(row.values).some((value) => value.trim() !== ''))
  const progress = draft.journal.entryId !== undefined || Object.keys(draft.journal.sent).length > 0
  const amend =
    draft.amend !== undefined &&
    [draft.amend.sequence, draft.amend.value, draft.amend.reason, draft.amend.by].some((value) => value.trim() !== '')
  return typed || progress || amend
}

/**
 * `owner` is the signed-in person's id. Without one there is no one to keep a
 * draft for, so the form works without the net.
 */
export function useDraft(key: string, owner: string | undefined, initial: () => Draft) {
  const [state, setState] = useState(() => {
    const stored = owner ? loadDraft(key, owner) : undefined
    return stored && hasContent(stored)
      ? { draft: stored, restored: true }
      : { draft: initial(), restored: false }
  })
  // The latest draft, for the save's journal callbacks, which run between renders.
  const latest = useRef(state.draft)

  const update = useCallback(
    (change: (draft: Draft) => Draft) => {
      const next = change(latest.current)
      latest.current = next
      if (owner && hasContent(next)) saveDraft(key, next, owner)
      else clearDraft(key)
      setState((s) => ({ ...s, draft: next }))
    },
    [key, owner],
  )

  const discard = useCallback(() => {
    clearDraft(key)
    const fresh = initial()
    latest.current = fresh
    setState({ draft: fresh, restored: false })
  }, [key, initial])

  return { draft: state.draft, restored: state.restored, update, discard }
}
