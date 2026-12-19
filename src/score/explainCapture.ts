// The engine's capture refusals in a scorer's words
// (score-capture.md WI-10). The UI branches on the code,
// never on the text; an unknown code shows the engine's own `detail`.

import { isApiError } from '../api/errors'

export function explainCaptureFailure(error: unknown): string {
  if (!isApiError(error)) return "That didn't save. Try again: what you typed is kept."
  switch (error.code) {
    case 'network.unreachable':
      return "SoarScore can't be reached, so this isn't saved yet. What you typed is kept: try again when you have signal."
    case 'auth.notAuthenticated':
      return 'Your sign-in has expired. Sign out, then sign in again. What you typed is kept.'
    case 'auth.capturePolicy.denied':
    case 'auth.forbidden':
      return "You're not admitted to enter scores for this competition. Ask an organiser."
    case 'auth.capturePolicy.notOwnEntry':
      return 'This competition lets pilots enter only their own scores — this entry belongs to someone else.'
    case 'eventStore.concurrencyConflict':
      return 'Someone saved to this pilot at the same moment. Try again.'
    case 'entry.drawNotAccepted':
      return "The draw hasn't been accepted yet, so scores can't be entered."
    case 'openEntry.taskRoundClosed':
      return 'This task-round has been completed or annulled. An organiser must reopen it before a new pilot can be entered.'
    case 'openEntry.competitorWithdrawn':
      return 'This pilot has withdrawn, so no new entry can be opened for them.'
    case 'openEntry.competitorNotDrawn':
      return "This pilot isn't drawn in this group."
    case 'openEntry.dummyFlownByGroupMember':
      return "A pilot drawn in this group can't fly its dummy. Choose someone from outside the group."
    case 'openEntry.dummyAlreadyFlown':
      return 'This dummy has already been flown. Each dummy is flown once.'
    case 'openEntry.dummyNotInGroup':
      return 'This group has no dummy with that name.'
    case 'openEntry.alreadyOpen':
      return "This pilot already has an entry here, but SoarScore can't tell which one. Ask an organiser to look at it."
    case 'openEntry.parameterUnbound':
    case 'entry.parameterUnbound':
      return `The organiser needs to set a value for this task first. ${error.detail ?? ''}`.trim()
    case 'openFlight.maxLaunchesExceeded':
      return `This task allows no more flights. ${error.detail ?? ''}`.trim()
    case 'openFlight.sequenceNotPositive':
      return 'Flight numbers start at 1.'
    case 'entry.annulled':
      return 'An organiser has annulled this entry, so nothing more can be recorded on it.'
    case 'captureMeasurement.flightNotFound':
    case 'amendMeasurement.flightNotFound':
      return "That flight hasn't been recorded for this pilot. Check the flight number."
    case 'amendMeasurement.notCaptured':
      return "Nothing has been recorded for that yet, so there's nothing to correct. Enter it in the form instead."
    case 'captureMeasurement.kindMismatch':
    case 'amendMeasurement.kindMismatch':
      return 'That value is the wrong kind for this measurement.'
    case 'captureMeasurement.metricNotDeclared':
    case 'amendMeasurement.metricNotDeclared':
      return "This task doesn't measure that."
    case 'captureMeasurement.readingNotOnScale':
    case 'amendMeasurement.readingNotOnScale':
      return "That reading isn't on the declared tape. Choose one from the list."
    case 'amendMeasurement.reasonRequired':
      return 'Say why the value is being corrected.'
    case 'amendMeasurement.byRequired':
      return 'Say who is making the correction.'
    default:
      return error.detail ?? `SoarScore refused this (${error.code}).`
  }
}

/** Why a score read came back refused, for the confirmation panel. */
export function explainScoreReadFailure(error: unknown): string {
  if (isApiError(error, 'score.reflightRequiresRuling')) {
    return 'Scores here are waiting on a reflight ruling from the organiser.'
  }
  if (isApiError(error) && (error.code.startsWith('score.') || error.code.startsWith('scoreTaskRound.'))) {
    return `SoarScore can't score this task-round yet: an organiser needs to look at it. ${error.detail ?? ''}`.trim()
  }
  if (isApiError(error, 'network.unreachable')) {
    return "SoarScore can't be reached to show the result. It will show when you're back online."
  }
  return "The result couldn't be loaded. Try again shortly."
}
