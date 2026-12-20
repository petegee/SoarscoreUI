// The organiser's act that declares the final results
// (organiser-day-board.md; moved to Close by director-shell-run-the-day.md
// WI-9). Shown on Close while the competition is provisional, and again after
// a new tie-break outcome (close-re-finalise.md WI-3). Organisers only.
// Confirming sends one command; the standings re-read settles the screen (law 7).
//
// When the engine refuses because not enough has been flown yet
// (`finalise.notEnoughRounds`, `finalise.notEnoughTasks`), the same dialog
// offers to complete every still-open round first, then declares. Where the
// class minimum still isn't met, it asks for the reason and sends the same
// command with `belowMinimumReason` (finalise-below-minimum.md WI-1): only
// after a refusal, since a reason sent with nothing unmet is itself refused.

import { Button, Stack, Text, TextInput, Textarea } from '@mantine/core'
import { useState } from 'react'
import { isApiError } from '../api/errors'
import { explainCommandFailure } from '../common/explainCommand'
import { withParameterLabels } from '../common/parameterLabels'
import { useCompetitionRecord } from '../common/queries'
import { drawAccepted, drawnTaskRounds, isClosed } from '../common/taskRounds'
import { InlineConfirm } from '../shell/InlineConfirm'
import { useCompleteTaskRound, useFinaliseCompetition } from './queries'

export function FinaliseCompetition({
  competitionId,
  personName,
  reFinalise = false,
}: {
  competitionId: string
  personName: string | null
  /** A tie-break outcome was recorded after the last declaration (close-re-finalise.md WI-3). */
  reFinalise?: boolean
}) {
  const [confirming, setConfirming] = useState(false)
  const [byName, setByName] = useState('')
  const [missingName, setMissingName] = useState(false)
  const [reason, setReason] = useState('')
  const [missingReason, setMissingReason] = useState(false)
  // Set when the engine refuses for a class minimum, so the reason step stays
  // through the next request and any unrelated failure (the mutation's own
  // error resets as soon as the next call starts).
  const [minimumRefused, setMinimumRefused] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [completeError, setCompleteError] = useState<unknown>(null)
  const finalise = useFinaliseCompetition(competitionId)
  const complete = useCompleteTaskRound(competitionId)
  const record = useCompetitionRecord(competitionId)

  if (!confirming) {
    return (
      <Stack gap="xs" align="flex-start">
        <Text size="sm" c="dimmed">
          {reFinalise
            ? 'A tie-break outcome has been recorded since the last declaration. Declare the standings again.'
            : 'When every round is flown, declare the standings above as the final results.'}
        </Text>
        <Button
          size="xs"
          variant="light"
          onClick={() => {
            setMissingName(false)
            setMissingReason(false)
            setCompleteError(null)
            setConfirming(true)
          }}
        >
          {reFinalise ? 'Re-finalise…' : 'Finalise…'}
        </Button>
      </Stack>
    )
  }

  const effectiveBy = (personName ?? byName).trim()
  const competition = record.data?.competition
  const openRounds = competition
    ? drawnTaskRounds(competition).filter(
        (drawn) => !isClosed(drawn.taskRound) && drawAccepted(competition, drawn.ref.phaseOrdinal),
      )
    : []
  const shortOfRounds = minimumRefused

  const onDeclared = () => {
    setByName('')
    setReason('')
    setMinimumRefused(false)
    setConfirming(false)
  }

  // A minimum refusal opens the reason step; a reason refused as not needed closes it again.
  const onRefused = (error: unknown) => {
    if (isApiError(error, 'finalise.notEnoughRounds') || isApiError(error, 'finalise.notEnoughTasks')) {
      setMinimumRefused(true)
    } else if (isApiError(error, 'finalise.reasonNotNeeded')) {
      setMinimumRefused(false)
    }
  }

  const cancel = () => {
    setReason('')
    setMinimumRefused(false)
    setMissingReason(false)
    finalise.reset()
    setConfirming(false)
  }

  const confirm = () => {
    if (!effectiveBy) {
      setMissingName(true)
      return
    }
    const belowMinimumReason = shortOfRounds ? reason.trim() : ''
    if (shortOfRounds && !belowMinimumReason) {
      setMissingReason(true)
      return
    }
    setMissingName(false)
    setMissingReason(false)
    finalise.mutate({ by: effectiveBy, belowMinimumReason }, { onSuccess: onDeclared, onError: onRefused })
  }

  const completeAll = async () => {
    if (!effectiveBy) {
      setMissingName(true)
      return
    }
    setMissingName(false)
    setCompleting(true)
    setCompleteError(null)
    try {
      for (const drawn of openRounds) {
        await complete.mutateAsync(drawn.ref)
      }
      finalise.mutate({ by: effectiveBy }, { onSuccess: onDeclared, onError: onRefused })
    } catch (error) {
      setCompleteError(error)
    } finally {
      setCompleting(false)
    }
  }

  const explain = (error: unknown) =>
    withParameterLabels(explainCommandFailure(error), competition?.adoptedRules.definition.parameters)
  const canCompleteAll = shortOfRounds && openRounds.length > 0

  return (
    <InlineConfirm
      title={reFinalise ? 'Re-finalise this competition?' : 'Finalise this competition?'}
      errors={[
        missingName && 'Give your name so the record shows who did this.',
        missingReason && 'Give the reason, so the record shows why this was declared below the class minimum.',
        finalise.isError && explain(finalise.error),
        completeError != null && explain(completeError),
      ]}
      confirm={{
        label: shortOfRounds ? 'Yes, declare below the minimum' : reFinalise ? 'Yes, re-finalise' : 'Yes, finalise',
      }}
      pending={finalise.isPending && !completing}
      onConfirm={confirm}
      onCancel={cancel}
      extraAction={
        canCompleteAll && (
          <Button loading={completing} variant="light" onClick={() => void completeAll()}>
            {`Complete all rounds`}
          </Button>
        )
      }
      footer={
        canCompleteAll && (
          <Text size="sm" c="dimmed">
            {`Completing marks each still-open round as flown, then declares. No new pilots can be entered for those rounds afterwards.`}
          </Text>
        )
      }
    >
      <Text size="sm">
        {reFinalise
          ? 'This declares the current standings again, so the recorded results include the new tie-break outcome. The earlier declaration stays as a previous revision, kept with your name.'
          : 'This declares the current standings as the final results, kept on the record with your name. The standings then show what was declared beside anything that changes after.'}
      </Text>
      {shortOfRounds && (
        <Textarea
          label="Why is this being declared below the class minimum?"
          description="Kept on the record beside what was missed. Asked again each time results are declared."
          value={reason}
          onChange={(event) => setReason(event.currentTarget.value)}
          autosize
          minRows={2}
        />
      )}
      {personName ? (
        <Text size="sm" c="dimmed">
          {`Recorded as ${personName}.`}
        </Text>
      ) : (
        <TextInput
          label="Your name"
          description="Kept with the competition's record"
          value={byName}
          onChange={(event) => setByName(event.currentTarget.value)}
          w={240}
        />
      )}
    </InlineConfirm>
  )
}
