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
    case 'http.404':
      // A non-ProblemDetails 404 means no route matched: the engine build is
      // older than the UI, not that the record is missing.
      return 'SoarScore does not offer this command. The engine may need updating.'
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
    case 'drawPhase.targetGroupSizeInvalid':
      return 'Group size must be at least 2.'
    case 'drawPhase.targetGroupSizesAndSizeBothSupplied':
      return 'Group sizes were sent both ways. Look again, then try again.'
    case 'drawPhase.targetGroupSizesCountMismatch':
      return error.detail ?? 'This class flies more than one task per round.'
    case 'drawPhase.targetGroupSizesEntryInvalid':
      return error.detail ?? 'Group size must be at least 2.'
    case 'drawPhase.groupBelowClassMinimum':
      return `That size is below the class minimum. ${error.detail ?? ''}`.trim()
    case 'drawPhase.fieldTooSmall':
      return `The field is smaller than that size. ${error.detail ?? ''}`.trim()
    case 'drawPhase.taskSelectionNotDistinct':
      return 'This class needs a different task every round. Change the repeated ones.'
    case 'drawPhase.unsupportedRoundComposition':
      return (
        error.detail ?? 'This phase schedules more than one task per round, which is not yet supported by the draw.'
      )
    case 'drawPhase.taskSelectionNotPermitted':
      return error.detail ?? 'This phase flies a fixed sequence, so there is no task choice to make.'
    case 'prescribeDraw.taskRoundsRequired':
      return `This class flies more than one task per round — supply groups for each task-round. ${error.detail ?? ''}`.trim()
    case 'prescribeDraw.taskRoundsNotPermitted':
      return error.detail ?? 'Supply either groups or task-rounds, not both.'
    case 'prescribeDraw.taskRoundCountMismatch':
      return error.detail ?? 'This class flies more than one task per round.'
    case 'acceptDraw.alreadyAccepted':
      return 'This draw has already been accepted.'
    case 'acceptDraw.noDrawnPhase':
    case 'rejectDraw.noDrawnPhase':
      return 'There is no draw any more. Look again.'
    case 'rejectDraw.reasonRequired':
      return 'Say why you are rejecting the draw.'
    case 'rejectDraw.entriesExist':
      return 'Scores have already been entered against this draw, so it can no longer be rejected.'
    case 'competition.parameter.notDeclared':
      return 'This class does not declare that parameter. Look again.'
    case 'competition.parameter.kindMismatch':
      return `That value is the wrong kind for this parameter. ${error.detail ?? ''}`.trim()
    case 'competition.parameter.valueNotAllowed':
      return 'The class only allows certain values here. Pick one of the offered choices.'
    case 'competition.parameter.frozen':
      return 'The draw has been accepted, so setup values can no longer be changed.'
    case 'competition.parameter.roundScopeIncomplete':
      return 'A value for one round needs both its phase and its round. Look again, then try again.'
    case 'competition.parameter.roundScopeNotPermitted':
      return 'This value is not chosen per round, so it cannot be set for one round.'
    case 'competition.parameter.roundNotFound':
      return 'That round has not been drawn. Look again.'
    case 'competition.parameter.notConsumedByTask':
      return error.detail ?? "This round's task does not use that value."
    case 'competition.parameter.roundFrozen':
      return 'This round is complete or annulled, so its values can no longer be changed.'
    case 'competition.parameter.roundInProgress':
      return 'Flights have already been opened in this round, so its values can no longer be changed.'
    case 'competition.parameter.byRequired':
    case 'configureBackToBackPolicy.byBlank':
    case 'configureTeamClassification.byBlank':
      return 'Give your name so the record shows who did this.'
    case 'declareInstruments.alreadyDeclared':
      return 'Tapes have already been picked. Change the pick instead of picking again.'
    case 'correctInstrumentDeclaration.notDeclared':
      return 'No tapes have been picked yet. Pick the set first.'
    case 'correctInstrumentDeclaration.reasonRequired':
      return 'Say why you are changing the tapes.'
    case 'competition.instruments.byRequired':
    case 'finalise.byRequired':
      return 'Give your name so the record shows who did this.'
    case 'defineProtectionGroup.nameBlank':
      return 'Give the group a name.'
    case 'defineProtectionGroup.nameTaken':
      return 'There is already a protection group with that name. Names are matched without regard to case, but a scoring team may share the name.'
    case 'addProtectionMember.drawExists':
    case 'removeProtectionMember.drawExists':
    case 'protectScoringTeam.drawExists':
      return 'Membership is frozen while a draw exists. Reject the draw first, then edit, then redraw.'
    case 'addProtectionMember.groupNotFound':
      return 'That group is gone. Look again.'
    case 'addProtectionMember.competitorNotFound':
      return 'That competitor is no longer entered. Look again.'
    case 'addProtectionMember.competitorWithdrawn':
      return 'They have withdrawn, so they cannot be added to a protection group.'
    case 'addProtectionMember.duplicateMembership':
      return 'They are already in this group. A competitor can be in several groups, but not twice in one.'
    case 'removeProtectionMember.membershipNotFound':
      return 'They are not in this group any more. Look again.'
    case 'defineScoringTeam.nameBlank':
      return 'Give the team a name.'
    case 'defineScoringTeam.nameTaken':
      return 'There is already a scoring team with this name.'
    case 'assignTeamMembership.teamNotFound':
      return 'That team is gone. Look again.'
    case 'assignTeamMembership.competitorNotFound':
      return 'That competitor is gone. Look again.'
    case 'assignTeamMembership.competitorWithdrawn':
      return 'They have withdrawn, so they cannot join a team.'
    case 'assignTeamMembership.competitorAlreadyAssigned':
      return 'They are already in another team. Clear that membership first.'
    case 'clearTeamMembership.membershipNotFound':
      return 'They hold no team membership to clear. Look again.'
    case 'protectScoringTeam.teamNotFound':
      return 'That team is gone. Look again.'
    case 'protectScoringTeam.noLiveMembers':
      return 'No one on this team is flying, so there is no one to keep apart.'
    case 'pilotGroup.name.blank':
      return 'Give the group a name.'
    case 'pilotGroup.nameTaken':
      return 'You already have a pilot group with that name.'
    case 'pilotGroup.members.duplicate':
      return 'Someone is listed twice. Look again, then try again.'
    case 'pilotGroup.memberAlreadyPresent':
      return 'They are already in this group.'
    case 'pilotGroup.memberNotFound':
      return 'They are not in this group any more. Look again.'
    case 'pilotGroup.unknownPerson':
      return 'SoarScore has no record of that person. Search again.'
    case 'pilotGroup.notFound':
    case 'pilotGroup.deleted':
    case 'pilotGroup.alreadyDeleted':
      return 'That group has been deleted. Look again.'
    case 'pilotGroup.ownerMissing':
      return 'Your sign-in is not linked to a person yet, so it cannot own a group. Sign out, then sign in again.'
    case 'completeTaskRound.alreadyComplete':
      return 'This task-round is already complete. Look again.'
    case 'completeTaskRound.annulled':
      return 'This task-round is annulled. Reopen it before completing it.'
    case 'annulTaskRound.alreadyAnnulled':
      return 'This task-round is already annulled. Look again.'
    case 'reopenTaskRound.notClosed':
      return 'This task-round is not complete or annulled, so there is nothing to reopen. Look again.'
    case 'annulTaskRound.reasonRequired':
    case 'reopenTaskRound.reasonRequired':
    case 'annulEntry.reasonRequired':
    case 'recordDiscretionaryPenalty.reasonRequired':
    case 'recordTieBreakOutcome.reasonRequired':
      return 'Say why. The reason is kept as the ruling.'
    case 'annulTaskRound.taskRoundNotFound':
    case 'reopenTaskRound.taskRoundNotFound':
    case 'recordPenalty.taskRoundNotFound':
      return 'That task-round is not in the draw any more. Look again.'
    case 'annulEntry.byRequired':
    case 'recordPenalty.byBlank':
    case 'recordTieBreakOutcome.byBlank':
      return 'Give your name so the record shows who did this.'
    case 'entry.annulled':
      return 'This entry has been annulled, so nothing more can be recorded against it.'
    case 'recordPenalty.infractionTypeNotDeclared':
      return "This competition's class has no such penalty. Look again."
    case 'recordPenalty.scopeNotAllowed':
    case 'recordPenalty.wrongScope':
      return "The class doesn't allow this penalty to apply that way. Pick another choice."
    case 'recordDiscretionaryPenalty.amountRequired':
      return 'Say how many points to deduct.'
    case 'recordDiscretionaryPenalty.amountNotPositive':
      return 'Points to deduct must be more than zero.'
    case 'recordDiscretionaryPenalty.amountForbidden':
      return 'Only a points deduction takes an amount. Clear it, or choose Deduct points.'
    case 'recordDiscretionaryPenalty.effectNotDefined':
      return 'SoarScore does not know that effect. Pick another.'
    case 'recordDiscretionaryPenalty.zeroFlightRefused':
      return "A discretionary penalty can't zero a single flight. Zero the round or task, or deduct points."
    case 'recordDiscretionaryPenalty.zeroEffectRequiresTaskRound':
    case 'recordPenalty.zeroEffectRequiresTaskRound':
      return 'This penalty zeroes a score, so choose the task-round it applies to.'
    case 'recordPenalty.competitorRequired':
      return 'Choose the pilot the penalty is against.'
    case 'recordPenalty.competitorNotFound':
      return 'That pilot is not in this competition any more. Look again.'
    case 'recordTieBreakOutcome.placingsMalformed':
      return 'Places start at 1. Pilots still level may share a place, and the next place then skips: 1, 1, 3.'
    case 'recordTieBreakOutcome.directiveNotAResolution':
    case 'recordTieBreakOutcome.directiveNotStated':
      return "The class doesn't settle this tie that way, so there is nothing to record."
    case 'recordTieBreakOutcome.competitorNotFound':
      return 'One of these pilots is not in this competition any more. Look again.'
    case 'recordTieBreakOutcome.phaseNotFound':
      return 'That phase is not drawn any more. Look again.'
    case 'finalise.noResults':
      return 'There are no results to declare yet. Enter scores before finalising.'
    case 'finalise.notEnoughRounds':
      // The engine's detail says how many rounds were flown and how many the class needs.
      return error.detail ?? 'Rounds have not all been marked Complete, so the results cannot be declared yet.'
    case 'finalise.notEnoughTasks':
      return error.detail ?? 'Not enough different tasks have been flown, so the results cannot be declared yet.'
    case 'finalise.parameterUnbound':
      return `A class value is missing, so the results cannot be declared. ${error.detail ?? ''}`.trim()
    case 'finalise.reasonNotNeeded':
      return error.detail ?? 'Nothing is below the class minimum any more, so no reason is needed. Try declaring again.'
    case 'finalise.alreadyFinalised':
      return 'This competition has already been finalised, and there is no new tie-break outcome to declare since the last finalisation. Look again for the declared results.'
    case 'finalise.teamResultsMissing':
    case 'finalise.teamResultsNotPermitted':
      return error.detail ?? `SoarScore refused this (${error.code}).`
    case 'appendReflightGroup.notPermitted':
      return "This class doesn't allow a new reflight group. The pilot rejoins the running order instead."
    case 'appendReflightGroup.newGroupNeverFormed':
      return 'This class never forms new reflight groups. The pilot rejoins the running order instead.'
    case 'appendReflightGroup.reasonRequired':
    case 'openEntry.reasonRequired':
      return 'Say why. The reason is kept with the reflight.'
    case 'appendReflightGroup.membersEmpty':
      return 'Choose the pilots who re-fly.'
    case 'appendReflightGroup.memberDuplicated':
      return 'A pilot can re-fly only once in a group. Remove the repeat.'
    case 'appendReflightGroup.memberNotRegistered':
      return "One of the pilots isn't entered in this competition. Look again."
    case 'appendReflightGroup.memberWithdrawn':
      return "One of the pilots has withdrawn, so they can't re-fly. Take them off the list."
    case 'appendReflightGroup.groupTooSmall':
      return 'The reflight group is too small for the class. Add pilots or choose a filler.'
    case 'appendReflightGroup.taskRoundNotFound':
    case 'assignSpots.taskRoundNotFound':
    case 'recordReflightRuling.taskRoundNotFound':
      return 'That task-round is no longer in the draw. Look again.'
    case 'appendReflightGroup.taskRoundAnnulled':
    case 'assignSpots.taskRoundAnnulled':
    case 'recordReflightRuling.taskRoundAnnulled':
      return 'This task-round is annulled. Reopen it before changing its reflights.'
    case 'assignSpots.groupNotFound':
      return 'That reflight group is no longer in the task-round. Look again.'
    case 'assignSpots.assignmentsEmpty':
      return 'Give each pilot in the group a spot.'
    case 'assignSpots.competitorNotInGroup':
    case 'assignSpots.memberMissing':
      return 'A pilot named for a spot isn’t in this group. Look again, then try again.'
    case 'assignSpots.competitorRepeated':
      return 'A pilot has two spots. Give each pilot one.'
    case 'assignSpots.spotDuplicated':
      return 'Two pilots have the same spot. Each spot can be used once.'
    case 'assignSpots.spotInvalid':
      return 'Spots run from 1 to the number of pilots in the group.'
    case 'openEntry.reflightAlreadyOpen':
      return 'This pilot already has a reflight entry for that round. Annul it first, on their page, to open another.'
    case 'openEntry.reflightDestinationTaken':
      return 'Another reflight already counts for that round. Annul it first, on the pilot’s page.'
    case 'openEntry.destinationOnOriginalRole':
      return 'Only a reflight can count for another round. An original flight counts for its own.'
    case 'openEntry.destinationNotEarlier':
      return 'A make-up flight can only count for an earlier round of the same task.'
    case 'openEntry.destinationNotFound':
      return 'No earlier round flies this task, so the flight has no round to count for.'
    case 'recordReflightRuling.selectionNotAResolution':
      return 'Choose which score counts: the reflight replaces the first, or the better of the two counts.'
    case 'recordReflightRuling.competitorNotFound':
      return "That pilot isn't entered in this competition. Look again."
    case 'recordReflightRuling.classRuleSpeaks':
      return 'The class rules already say which score counts, so no ruling is needed.'
    default:
      if (error.code.startsWith('tapeComposition.')) {
        return `That tape cannot score this class. ${error.detail ?? ''}`.trim()
      }
      return error.detail ?? `SoarScore refused this (${error.code}).`
  }
}

/**
 * A refusal on an existing pilot group (pilot-groups.md WI-2). Two codes read
 * differently here. `auth.forbidden` means either the Organiser role is gone
 * or the group is another organiser's, and the engine doesn't say which. A
 * unique clash can only be with one of the caller's own names.
 */
export function explainPilotGroupFailure(error: unknown): string {
  if (isApiError(error, 'auth.forbidden')) return 'Only organisers can do this, and only with their own pilot groups.'
  if (isApiError(error, 'eventStore.uniqueConstraintViolation')) return 'You already have a pilot group with that name.'
  return explainCommandFailure(error)
}

/**
 * A refusal to link a sign-in to a person (link-sign-in.md WI-4). The only
 * unique clash possible is the sign-in itself, already linked to someone else.
 */
export function explainLinkSignInFailure(error: unknown): string {
  if (isApiError(error, 'eventStore.uniqueConstraintViolation')) {
    return 'That sign-in already belongs to someone else in SoarScore, so it was not linked.'
  }
  if (isApiError(error, 'person.identityAlreadyLinked')) return 'That sign-in is already linked to them.'
  if (isApiError(error, 'person.notFound')) return 'SoarScore has no record of that person. Search again.'
  return explainCommandFailure(error)
}
