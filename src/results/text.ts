// Small pieces of Results wording, kept out of the components so they can be
// shared (and so React's fast refresh sees component-only files).

import type { Schema } from '../api/client'
import { notRecordedCount } from '../common/recording'

/** "14:32:05", when the engine last answered. */
export function timeOf(at: number): string {
  return new Date(at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/** How much of a task-round is recorded, from the lengths of the engine's lists. */
export function recordedText(recording: Schema<'TaskRoundRecordingView'>): string {
  const { notRecorded, expected } = notRecordedCount(recording)
  return notRecorded === 0 ? `All ${expected} recorded` : `${notRecorded} of ${expected} not recorded yet`
}
