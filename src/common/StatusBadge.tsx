// One colour and word for each state, wherever it is met
// (shared-status-and-headings.md WI-1). The states are the engine's own
// (task-round, draw, recording, result); nothing here decides which one holds.
// Colours say the same thing everywhere: blue is open, green is done well,
// orange and yellow want something more, red means it doesn't count, gray is
// settled or plain fact.

import { Badge, type BadgeProps } from '@mantine/core'
import type { Schema } from '../api/client'

type Look = { word: string; color?: string; variant?: 'default' }

const STATUS = {
  // TaskRoundState, as the engine names it.
  Drawn: { word: 'Drawn', color: 'blue' },
  InProgress: { word: 'In progress', color: 'blue' },
  Complete: { word: 'Complete', color: 'gray' },
  Annulled: { word: 'Annulled', color: 'red' },
  // Results not yet closed or finalised.
  provisional: { word: 'Provisional', color: 'orange' },
  // The draw.
  accepted: { word: 'Accepted', color: 'green' },
  proposed: { word: 'Waiting for your decision', color: 'yellow' },
  // A pilot's recording (score/status.ts). "Not recorded" is how every pilot
  // starts the day, so it is plain, never a warning colour.
  notRecorded: { word: 'Not recorded', variant: 'default' },
  noFlights: { word: 'No flights', color: 'orange' },
  missing: { word: 'Missing values', color: 'yellow' },
  recorded: { word: 'Recorded', color: 'green' },
  notExpected: { word: 'Not flying', color: 'gray' },
  // An entry's result.
  scored: { word: 'Scored', color: 'green' },
  noResult: { word: 'No result', color: 'gray' },
} satisfies Record<Schema<'TaskRound'>['state'], Look> & Record<string, Look>

export type Status = keyof typeof STATUS

export function StatusBadge({ status, size }: { status: Status; size?: BadgeProps['size'] }) {
  const look: Look = STATUS[status]
  const { word, color, variant = 'light' as const } = look
  return (
    <Badge color={color} variant={variant} size={size} style={{ flexShrink: 0 }}>
      {word}
    </Badge>
  )
}
