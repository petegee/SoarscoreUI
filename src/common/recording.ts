// How much of a task-round is recorded, from the engine's recording view.
// Shared by Score and Results (score-capture.md WI-3;
// engineering-rigour.md WI-3).

import type { Schema } from '../api/client'

type Recording = Schema<'TaskRoundRecordingView'>

/** How many expected pilots have no entry yet: the length of the engine's lists. */
export function notRecordedCount(recording: Recording): { notRecorded: number; expected: number } {
  return recording.groups.reduce(
    (counts, group) => ({
      notRecorded: counts.notRecorded + group.notRecordedCompetitorRefs.length,
      expected: counts.expected + group.expectedCompetitorRefs.length,
    }),
    { notRecorded: 0, expected: 0 },
  )
}
