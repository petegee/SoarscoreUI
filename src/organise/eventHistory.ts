// Display helpers for the event history
// (kanban/in-progress/competition-event-history.md). Pure: they only decide
// how the engine's log reads, never what it says.

import type { Schema } from '../api/client'

type Actor = Schema<'Actor'>
type EventLogStream = Schema<'EventLogStreamView'>
type EventLogEvent = Schema<'EventLogEventView'>

/** The filter value for events with no named person behind them. */
export const NO_PERSON = '__no-person__'

/**
 * Who an event is attributed to, as a stable key: the person's id, or
 * NO_PERSON for events with no actor (recorded before attribution existed) and
 * for system, machine and anonymous callers.
 */
export function actorKey(actor: Actor | null): string {
  if (actor?.kind === 'Person' && actor.personId?.value) return actor.personId.value
  return NO_PERSON
}

/** The person ids behind a log, each once, in first-seen order. */
export function actorPersonIds(streams: readonly EventLogStream[]): string[] {
  const ids = new Set<string>()
  for (const stream of streams) {
    for (const event of stream.events) {
      const key = actorKey(event.actor)
      if (key !== NO_PERSON) ids.add(key)
    }
  }
  return [...ids]
}

/**
 * How an actor reads on a card. A person shows by name; one whose name could
 * not be read shows as unknown, never as an id. The rest say what they are.
 */
export function actorLabel(actor: Actor | null, name: string | undefined): string {
  if (!actor) return 'Not recorded'
  switch (actor.kind) {
    case 'Person':
      return name ?? 'Unknown person'
    case 'System':
      return 'SoarScore (automatic)'
    case 'Machine':
      return 'Connected system'
    case 'Anonymous':
      return 'Not signed in'
  }
}

/**
 * The card's line for events with no named person: what we do know, in
 * plain words. A person's own events show by name instead.
 */
export function actorNote(actor: Actor | null): string {
  if (!actor) return 'Who did this wasn’t recorded.'
  switch (actor.kind) {
    case 'Person':
      return 'Who did this couldn’t be read.'
    case 'System':
      return 'Done by SoarScore itself.'
    case 'Machine':
      return 'Done by a connected system.'
    case 'Anonymous':
      return 'Done without signing in.'
  }
}

/** `penaltyRecorded` as "Penalty recorded"; names the engine adds later read the same way. */
export function eventTitle(name: string): string {
  const words = name
    .replace(/[._-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The stream's heading: the engine's label for an entry, "Competition" for the competition itself. */
export function streamTitle(stream: EventLogStream): string {
  return stream.kind === 'competition' ? 'Competition' : (stream.label ?? 'Entry')
}

/** Whether an event passes the text and person filters. The text also matches the actor's name. */
export function eventMatches(
  stream: EventLogStream,
  event: EventLogEvent,
  {
    text,
    person,
    actorName,
  }: { text: string; person: string; actorName: string },
): boolean {
  if (person !== '' && actorKey(event.actor) !== person) return false
  if (text === '') return true
  const haystack = [
    streamTitle(stream),
    event.name,
    eventTitle(event.name),
    event.summary ?? '',
    actorName,
  ]
    .join(' ')
    .toLowerCase()
  return haystack.includes(text)
}

/** When the engine appended an event, in the viewer's own time zone: "Sat 3 Oct, 2:01 pm". */
export function formatRecordedAt(recordedAt: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(recordedAt))
}
