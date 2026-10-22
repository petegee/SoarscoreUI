// This device's unsaved drafts in local storage
// (kanban/in-progress/engineering-rigour.md WI-2). The one place drafts touch
// browser storage: what a draft holds is its owner's business
// (src/score/draft.ts); whose it is and how long it lasts is decided here.
//
// Phones get borrowed, so a draft is kept for the person who typed it and no
// one else. Each is stored with its owner and when it was last saved. One that
// belongs to someone else, or is over a week old, is discarded when read and
// when someone signs in. Signing out from the person menu clears them all,
// after saying how many there are, and stops any save still in flight from
// writing one back.
//
// Drafts written before owners were kept have none. The first person to sign
// in on the device takes them over, so the deploy that brought owners in
// didn't wipe drafts from scorers' phones. After that, drafts are owned.
//
// The week is about storage, not capture: it never stops anyone recording a
// flight (law 6, NFR-4). Drafts exist to survive a reload mid-day.
//
// Storage is a convenience: when it is missing, full or blocked, nothing here
// throws and the forms still work, just without the net.

import type { Person } from '../session/useSession'

export const DRAFT_PREFIX = 'soarscore.capture.v1'

/** How long a draft is kept after its last save. */
export const DRAFT_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

/** A draft as stored: whose it is, and when it was last saved (epoch ms). */
interface Stored {
  owner: string
  savedAt: number
  draft: unknown
}

/** Who a draft is kept for: the signed-in person's id, when they have one. */
export function draftOwner(person: Person): string | undefined {
  return person.personId?.value?.toLowerCase() || undefined
}

// Set at sign-out, so a save that finishes afterwards can't write its draft
// back; cleared when someone signs in again (pruneDrafts with an owner).
let signedOut = false

/**
 * The owner's draft under `key`, if it is theirs, fresh and passes `isDraft`.
 * An unowned one becomes theirs. Anything else there is discarded.
 */
export function readDraft<T>(key: string, owner: string, isDraft: (value: unknown) => value is T, now = Date.now()): T | undefined {
  try {
    const found = parse(window.localStorage.getItem(key))
    if (found?.kind === 'unowned' && isDraft(found.draft)) {
      writeDraft(key, found.draft, owner, now)
      return found.draft
    }
    if (found?.kind === 'owned' && keep(found.stored, owner, now) && isDraft(found.stored.draft)) {
      return found.stored.draft
    }
    window.localStorage.removeItem(key)
    return undefined
  } catch {
    return undefined
  }
}

export function writeDraft(key: string, draft: unknown, owner: string, now = Date.now()): void {
  if (signedOut) return
  try {
    const stored: Stored = { owner, savedAt: now, draft }
    window.localStorage.setItem(key, JSON.stringify(stored))
  } catch {
    // Private mode or a full store: the form still works, just without a net.
  }
}

export function removeDraft(key: string): void {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // As above.
  }
}

/** How many drafts this device holds, whoever's: what signing out would discard. */
export function countDrafts(): number {
  return draftKeys().length
}

/**
 * Tidies this device's drafts. With an owner (someone has signed in), they
 * take over any unowned drafts, everyone else's go, and drafts may be written
 * again. Without one, only expired drafts go. Expired drafts go either way.
 */
export function pruneDrafts(owner: string | undefined, now = Date.now()): void {
  if (owner) signedOut = false
  for (const key of draftKeys()) {
    try {
      const found = parse(window.localStorage.getItem(key))
      if (found?.kind === 'unowned') {
        if (owner) writeDraft(key, found.draft, owner, now)
      } else if (!found || !keep(found.stored, owner ?? found.stored.owner, now)) {
        window.localStorage.removeItem(key)
      }
    } catch {
      // As above.
    }
  }
}

/** Discards every draft on this device, whoever's, and writes none until someone signs in: signing out. */
export function clearAllDrafts(): void {
  signedOut = true
  for (const key of draftKeys()) removeDraft(key)
}

function keep(stored: Stored, owner: string, now: number): boolean {
  return stored.owner === owner && now - stored.savedAt < DRAFT_LIFETIME_MS
}

type Found = { kind: 'owned'; stored: Stored } | { kind: 'unowned'; draft: unknown }

/** What is stored: an owned draft, one from before owners were kept, or (undefined) nothing usable. */
function parse(text: string | null): Found | undefined {
  if (!text) return undefined
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!isRecord(value)) return undefined
  if (!('owner' in value)) return { kind: 'unowned', draft: value }
  const { owner, savedAt, draft } = value
  return typeof owner === 'string' && owner !== '' && typeof savedAt === 'number'
    ? { kind: 'owned', stored: { owner, savedAt, draft } }
    : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function draftKeys(): string[] {
  try {
    const store = window.localStorage
    const keys: string[] = []
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      if (key?.startsWith(`${DRAFT_PREFIX}:`)) keys.push(key)
    }
    return keys
  } catch {
    return []
  }
}
