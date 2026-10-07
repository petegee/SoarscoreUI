// Picking the landing tapes in force from the seeded catalogue
// (kanban/in-progress/class-parameters-and-instruments.md WI-3). No tape
// authoring anywhere (owner MVP stance): one pick is one
// /declare-instruments, a repick one /correct-instrument-declaration with a
// reason (law 5). The picked scale is copied field-for-field.

import { Alert, Button, Group, NativeSelect, Stack, Text, TextInput, Title } from '@mantine/core'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { LoadFailed, PageLoader } from '../shell/notices'
import { explainCommandFailure } from './explainCommand'
import { useCorrectInstrumentDeclaration, useDeclareInstruments, useTapes } from './queries'

type Competition = Schema<'Competition'>
type TapeView = Schema<'TapeView'>
type DeclaredInstrument = Schema<'DeclaredInstrument'>

export function TapesPanel({
  competitionId,
  competition,
  personName,
}: {
  competitionId: string
  competition: Competition
  personName: string | null
}) {
  const tapes = useTapes()
  if (tapes.isError) return <LoadFailed error={tapes.error} onRetry={() => void tapes.refetch()} />
  if (tapes.isPending) return <PageLoader label="Loading the tapes…" />

  const declared = competition.declaredInstruments?.instruments ?? null
  const metrics = landingMetrics(competition)

  return (
    <Stack gap="md">
      <Title order={2} size="h3">
        Landing tapes
      </Title>
      {metrics.length === 0 ? (
        <Text size="sm" c="dimmed">
          This class scores no landing tables, so there is nothing a tape could read.
        </Text>
      ) : declared === null ? (
        <PickTapes
          competitionId={competitionId}
          tapes={tapes.data}
          metric={metrics.length === 1 ? metrics[0] : undefined}
          metrics={metrics}
          personName={personName}
        />
      ) : (
        <RepickTapes
          competitionId={competitionId}
          tapes={tapes.data}
          current={declared}
          metric={metrics.length === 1 ? metrics[0] : undefined}
          metrics={metrics}
          personName={personName}
        />
      )}
    </Stack>
  )
}

/**
 * Number metrics a lookup table scores, wherever the term sits — the same
 * reach the engine composes a tape against. A tape only changes what a
 * landing table awards, so anything else is never offered.
 */
function landingMetrics(competition: Competition): string[] {
  const refs = new Set<string>()
  const visit = (term: Schema<'ScoreTerm'>) => {
    if (term.$kind === 'lookup') refs.add(term.metricRef)
    else if (term.$kind === 'conditional') {
      visit(term.then)
      if (term.else) visit(term.else)
    }
  }
  for (const phase of competition.adoptedRules.definition.phases) {
    for (const task of phase.tasks) {
      for (const term of task.score) visit(term)
      for (const term of task.scoreNormalised ?? []) visit(term)
    }
  }
  const names = new Set<string>()
  for (const phase of competition.adoptedRules.definition.phases) {
    for (const task of phase.tasks) {
      for (const metric of task.metrics) {
        if (metric.kind === 'Number' && refs.has(metric.name)) names.add(metric.name)
      }
    }
  }
  return [...names]
}

/** A catalogue tape copied into a declaration, field-for-field. */
function asDeclared(tape: TapeView, metric: string): DeclaredInstrument {
  return {
    instrument: tape.displayName,
    metric,
    scale: {
      unit: tape.unit,
      marks: tape.marks.map((m) => ({ upTo: m.upTo, reading: m.reading })),
      offScaleReading: tape.offTapeReading,
    },
  }
}

function tapeLabel(tape: TapeView): string {
  return `${tape.displayName} — ${tape.marks.length} marks in ${tape.unit}`
}

function PickTapes({
  competitionId,
  tapes,
  metric,
  metrics,
  personName,
}: {
  competitionId: string
  tapes: TapeView[]
  metric: string | undefined
  metrics: string[]
  personName: string | null
}) {
  const declare = useDeclareInstruments(competitionId)
  const [key, setKey] = useState('')
  const [chosenMetric, setChosenMetric] = useState(metrics[0] ?? '')
  const [by, setBy] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const effectiveMetric = metric ?? chosenMetric

  const send = (instruments: DeclaredInstrument[]) => {
    const effectiveBy = (personName ?? by).trim()
    if (!effectiveBy) {
      setProblem('Give your name so the record shows who did this.')
      return
    }
    setProblem(null)
    declare.mutate({ instruments, by: effectiveBy })
  }

  const picked = tapes.find((t) => t.key === key)

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        No tapes picked: landings are plain distances. Pick the tape your club reads on, or confirm
        distances only.
      </Text>
      {metric === undefined && (
        <NativeSelect
          label="Reads"
          value={chosenMetric}
          onChange={(e) => setChosenMetric(e.currentTarget.value)}
          data={metrics.map((m) => ({ value: m, label: m }))}
          w={240}
        />
      )}
      <NativeSelect
        label="Tape"
        value={key}
        onChange={(e) => setKey(e.currentTarget.value)}
        data={[{ value: '', label: 'Choose' }, ...tapes.map((t) => ({ value: t.key, label: tapeLabel(t) }))]}
        w={320}
      />
      {metric !== undefined && <MetricLine metric={metric} />}
      {personName ? (
        <Text size="sm" c="dimmed">
          Recorded as {personName}.
        </Text>
      ) : (
        <TextInput label="Your name" value={by} onChange={(e) => setBy(e.currentTarget.value)} w={240} />
      )}
      {problem && (
        <Text size="sm" c="red" role="alert">
          {problem}
        </Text>
      )}
      {declare.isError && (
        <Alert color="red" role="alert" title="Couldn't pick">
          {explainCommandFailure(declare.error)}
        </Alert>
      )}
      <Group gap="sm">
        <Button
          size="xs"
          disabled={!picked || !effectiveMetric}
          loading={declare.isPending}
          onClick={() => picked && effectiveMetric && send([asDeclared(picked, effectiveMetric)])}
        >
          Pick this tape
        </Button>
        <Button size="xs" variant="default" loading={declare.isPending} onClick={() => send([])}>
          Distances only
        </Button>
        {declare.isSuccess && (
          <Text size="sm" c="dimmed" role="status">
            Saved.
          </Text>
        )}
      </Group>
    </Stack>
  )
}

function RepickTapes({
  competitionId,
  tapes,
  current,
  metric,
  metrics,
  personName,
}: {
  competitionId: string
  tapes: TapeView[]
  current: DeclaredInstrument[]
  metric: string | undefined
  metrics: string[]
  personName: string | null
}) {
  const correct = useCorrectInstrumentDeclaration(competitionId)
  const [key, setKey] = useState('')
  const [chosenMetric, setChosenMetric] = useState(metrics[0] ?? '')
  const [reason, setReason] = useState('')
  const [by, setBy] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const effectiveMetric = metric ?? chosenMetric

  const send = (instruments: DeclaredInstrument[] | null) => {
    if (instruments === null) {
      setProblem('Choose a tape first.')
      return
    }
    if (!reason.trim()) {
      setProblem('Say why you are changing the tapes.')
      return
    }
    const effectiveBy = (personName ?? by).trim()
    if (!effectiveBy) {
      setProblem('Give your name so the record shows who did this.')
      return
    }
    setProblem(null)
    correct.mutate({ instruments, reason: reason.trim(), by: effectiveBy })
  }

  const picked = tapes.find((t) => t.key === key)
  const chosen = !key ? [] : picked && effectiveMetric ? [asDeclared(picked, effectiveMetric)] : null

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        {current.length === 0
          ? 'Distances only: landings are plain distances.'
          : `${current.map((d) => `${d.instrument} on ${d.metric}`).join(', ')}.`}{' '}
        Changing the pick replaces the whole set and re-scores from the raw record.
      </Text>
      {metric === undefined && (
        <NativeSelect
          label="Reads"
          value={chosenMetric}
          onChange={(e) => setChosenMetric(e.currentTarget.value)}
          data={metrics.map((m) => ({ value: m, label: m }))}
          w={240}
        />
      )}
      <NativeSelect
        label="Tape"
        value={key}
        onChange={(e) => setKey(e.currentTarget.value)}
        data={[{ value: '', label: 'Choose' }, ...tapes.map((t) => ({ value: t.key, label: tapeLabel(t) }))]}
        w={320}
      />
      <TextInput label="Why the change" value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
      {personName ? (
        <Text size="sm" c="dimmed">
          Recorded as {personName}.
        </Text>
      ) : (
        <TextInput label="Your name" value={by} onChange={(e) => setBy(e.currentTarget.value)} w={240} />
      )}
      {problem && (
        <Text size="sm" c="red" role="alert">
          {problem}
        </Text>
      )}
      {correct.isError && (
        <Alert color="red" role="alert" title="Couldn't change">
          {explainCommandFailure(correct.error)}
        </Alert>
      )}
      <Group gap="sm">
        <Button size="xs" disabled={!picked || !effectiveMetric} loading={correct.isPending} onClick={() => send(chosen)}>
          Change tapes
        </Button>
        <Button size="xs" variant="default" loading={correct.isPending} onClick={() => send([])}>
          Distances only
        </Button>
        {correct.isSuccess && (
          <Text size="sm" c="dimmed" role="status">
            Saved.
          </Text>
        )}
      </Group>
    </Stack>
  )
}

function MetricLine({ metric }: { metric: string }) {
  return (
    <Text size="sm" c="dimmed">
      Reads {metric}.
    </Text>
  )
}
