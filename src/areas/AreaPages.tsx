// Stand-ins for the areas whose stories haven't built them yet
// (kanban/completed/app-shell-and-navigation.md WI-5). Score was replaced by
// src/score/ (kanban/in-progress/score-capture.md), which keeps its gate.

import { ComingSoon } from '../shell/notices'

/** Replaced by kanban/backlog/results-and-standings.md. */
export function ResultsPage() {
  return (
    <ComingSoon title="Results">
      Current standings and each round's results are on their way.
    </ComingSoon>
  )
}
