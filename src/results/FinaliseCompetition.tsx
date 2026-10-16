// The organiser's act that declares the final results
// (kanban/backlog/organiser-day-board.md). Shown on the Results page while
// the competition is still provisional, organisers only. Confirming sends one
// command; the standings re-read settles the screen (law 7).
//
// When the engine refuses because not enough has been flown yet
// (`finalise.notEnoughRounds`, `finalise.notEnoughTasks`), the same dialog
// offers to complete every still-open round first, then declares.

import { Alert, Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { useState } from 'react'
import { isApiError } from '../api/errors'
import { explainCommandFailure } from '../organise/explainCommand'
import { withParameterLabels } from '../organise/parameters'
import { useCompetitionRecord } from '../organise/queries'
import { drawAccepted, drawnTaskRounds, isClosed } from '../score/capture'
import { useCompleteTaskRound, useFinaliseCompetition } from './queries'

export function FinaliseCompetition({
  competitionId,
  personName,
}: {
  competitionId: string
  personName: string | null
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
          When every round is flown, declare the standings above as the final results.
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
          Finalise…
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
    isApiError(finalise.error, 'finalise.notEnoughRounds') ||
    isApiError(finalise.error, 'finalise.notEnoughTasks')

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

  return (
    <Alert color="blue" title="Finalise this competition?" role="group">
      <Stack gap="sm">
        <Text size="sm">
          This declares the current standings as the final results, kept on the record with your name. The
          standings then show what was declared beside anything that changes after.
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
        {missingName && (
          <Text size="sm" c="red" role="alert">
            Give your name so the record shows who did this.
          </Text>
        )}
        {finalise.isError && (
          <Text size="sm" c="red" role="alert">
            {withParameterLabels(
              explainCommandFailure(finalise.error),
              competition?.adoptedRules.definition.parameters,
            )}
          </Text>
        )}
        {completeError != null && (
          <Text size="sm" c="red" role="alert">
            {withParameterLabels(
              explainCommandFailure(completeError),
              competition?.adoptedRules.definition.parameters,
            )}
          </Text>
        )}
        <Group gap="xs">
          <Button loading={finalise.isPending && !completing} onClick={confirm}>
            Yes, finalise
          </Button>
          {shortOfRounds && openRounds.length > 0 && (
            <Button loading={completing} variant="light" onClick={() => void completeAll()}>
              {`Complete all rounds`}
            </Button>
          )}
          <Button variant="default" onClick={() => setConfirming(false)}>
            No
          </Button>
        </Group>
        {shortOfRounds && openRounds.length > 0 && (
          <Text size="sm" c="dimmed">
            {`Completing marks each still-open round as flown, then declares. No new pilots can be entered for those rounds afterwards.`}
          </Text>
        )}
      </Stack>
    </Alert>
  )
}
