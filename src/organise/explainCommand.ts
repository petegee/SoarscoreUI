import { isApiError } from '../api/errors'

/**
 * What to tell an organiser whose command the engine refused. Known codes get
 * the UI's own words. Otherwise the engine's `detail`, which is written for
 * people, is shown as it is. The UI branches on the code, never on the text.
 */
export function explainCommandFailure(error: unknown): string {
  if (!isApiError(error)) return "That didn't work. Try again."
  switch (error.code) {
    case 'network.unreachable':
      return "SoarScore can't be reached. Check your connection, then try again."
    case 'auth.notAuthenticated':
      return 'Your sign-in has expired. Sign out, then sign in again.'
    case 'auth.forbidden':
      return 'Only organisers can do this.'
    case 'eventStore.concurrencyConflict':
      return 'Someone changed this at the same moment. Look again, then try again.'
    case 'competition.field.frozen':
      return 'The draw has been accepted, so no one else can be entered.'
    case 'competition.competitor.alreadyRegistered':
      return "They're already entered in this competition."
    case 'drawPhase.alreadyDrawn':
      return 'A draw already exists. Reject it before drawing again.'
    case 'drawPhase.fieldEmpty':
      return 'No one is entered, so there is no one to draw.'
    case 'drawPhase.parameterUnbound':
      return `The class needs a value chosen before it can be drawn. ${error.detail ?? ''}`.trim()
    case 'drawPhase.taskSelectionNotDistinct':
      return 'This class needs a different task every round. Change the repeated ones.'
    case 'acceptDraw.alreadyAccepted':
      return 'This draw has already been accepted.'
    case 'acceptDraw.noDrawnPhase':
    case 'rejectDraw.noDrawnPhase':
      return 'There is no draw any more. Look again.'
    case 'rejectDraw.reasonRequired':
      return 'Say why you are rejecting the draw.'
    case 'rejectDraw.entriesExist':
      return 'Scores have already been entered against this draw, so it can no longer be rejected.'
    default:
      return error.detail ?? `SoarScore refused this (${error.code}).`
  }
}
