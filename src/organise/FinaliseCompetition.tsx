// The organiser's act that declares the final results
// (organiser-day-board.md; moved to Close by director-shell-run-the-day.md
// WI-9). Shown on Close while the competition is provisional, and again after
// a new tie-break outcome (close-re-finalise.md WI-3). Organisers only.
// Confirming sends one command; the standings re-read settles the screen (law 7).
//
// When the engine refuses because not enough has been flown yet
// (`finalise.notEnoughRounds`, `finalise.notEnoughTasks`), the same dialog
// offers to complete every still-open round first, then declares.

import { Button, Stack, Text, TextInput } from '@mantine/core'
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
  const shortOfRounds =
    isApiError(finalise.error, 'finalise.notEnoughRounds') || isApiError(finalise.error, 'finalise.notEnoughTasks')

  const confirm = () => {
    if (!effectiveBy) {
      setMissingName(true)
      return
    }
    setMissingName(false)
    finalise.mutate(effectiveBy, {
      onSuccess: () => {
        setByName('')
        setConfirming(false)
      },
    })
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
      finalise.mutate(effectiveBy, {
        onSuccess: () => {
          setByName('')
          setConfirming(false)
        },
      })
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
        finalise.isError && explain(finalise.error),
        completeError != null && explain(completeError),
      ]}
      confirm={{ label: reFinalise ? 'Yes, re-finalise' : 'Yes, finalise' }}
      pending={finalise.isPending && !completing}
      onConfirm={confirm}
      onCancel={() => setConfirming(false)}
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
