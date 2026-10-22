// Picking the landing tapes in force from the seeded catalogue
// (kanban/in-progress/class-parameters-and-instruments.md WI-3). No tape
// authoring anywhere (owner MVP stance). The pick is an input until the
// page's one Save declares or corrects it; the picked scale is copied
// field-for-field.

import { Alert, NativeSelect, Stack, Text, TextInput, Title } from '@mantine/core'
import type { Schema } from '../api/client'
import { metricName } from '../score/capture'
import { LoadFailed, PageLoader } from '../shell/notices'
import { isAccepted, livePhase } from './draw'
import { explainCommandFailure } from './explainCommand'
import { useTapes } from './queries'
import { landingMetrics, tapeLabel } from './tapes'

type Competition = Schema<'Competition'>
type DeclaredInstrument = Schema<'DeclaredInstrument'>

export function TapesPanel({
  competition,
  selection,
  metricChoice,
  reason,
  problem,
  saveError,
  onSelectionChange,
  onMetricChange,
  onReasonChange,
}: {
  competition: Competition
  /** The tape key, 'none' for distances only, or '' for no choice yet. */
  selection: string
  metricChoice: string
  reason: string
  problem: string | null
  saveError: unknown
  onSelectionChange: (selection: string) => void
  onMetricChange: (metric: string) => void
  onReasonChange: (reason: string) => void
}) {
  const tapes = useTapes()
  const declared = competition.declaredInstruments?.instruments ?? null
  const metrics = landingMetrics(competition)
  const phase = livePhase(competition)
  const frozen = phase !== undefined && isAccepted(phase)

  if (frozen) {
    const tapeValue =
      declared === null
        ? 'No tapes picked — plain distances'
        : declared.length === 0
          ? 'Distances only'
          : declared.map((d) => `${d.instrument} on ${metricName(d.metric).toLowerCase()}`).join(', ')
    return (
      <Stack gap="md">
        <Title order={2} size="h3">
          Landing tapes
        </Title>
        {metrics.length === 0 ? (
          <Text size="sm" c="dimmed">
            This class scores no landing tables, so there is nothing a tape could read.
          </Text>
        ) : (
          <Stack gap="xs">
            <TextInput label="Tape" value={tapeValue} onChange={() => {}} w={320} disabled />
            <Text size="sm" c="dimmed">
              The draw has been accepted, so the tapes can no longer be changed.
            </Text>
          </Stack>
        )}
      </Stack>
    )
  }

  if (tapes.isError) return <LoadFailed error={tapes.error} onRetry={() => void tapes.refetch()} />
  if (tapes.isPending) return <PageLoader label="Loading the tapes…" />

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
          tapes={tapes.data}
          selection={selection}
          metric={metrics.length === 1 ? metrics[0] : undefined}
          metrics={metrics}
          metricChoice={metricChoice}
          problem={problem}
          saveError={saveError}
          onSelectionChange={onSelectionChange}
          onMetricChange={onMetricChange}
        />
      ) : (
        <RepickTapes
          current={declared}
          tapes={tapes.data}
          selection={selection}
          metric={metrics.length === 1 ? metrics[0] : undefined}
          metrics={metrics}
          metricChoice={metricChoice}
          reason={reason}
          problem={problem}
          saveError={saveError}
          onSelectionChange={onSelectionChange}
          onMetricChange={onMetricChange}
          onReasonChange={onReasonChange}
        />
      )}
    </Stack>
  )
}

function TapeSelect({
  tapes,
  selection,
  keepLabel,
  onChange,
}: {
  tapes: Schema<'TapeView'>[]
  selection: string
  keepLabel: string
  onChange: (selection: string) => void
}) {
  return (
    <NativeSelect
      label="Tape"
      value={selection}
      onChange={(e) => onChange(e.currentTarget.value)}
      data={[
        { value: '', label: keepLabel },
        { value: 'none', label: 'Distances only' },
        ...tapes.map((t) => ({ value: t.key, label: tapeLabel(t) })),
      ]}
      w={320}
    />
  )
}

function MetricPicker({
  metric,
  metrics,
  metricChoice,
  onChange,
}: {
  metric: string | undefined
  metrics: string[]
  metricChoice: string
  onChange: (metric: string) => void
}) {
  if (metric !== undefined) return <MetricLine metric={metric} />
  return (
    <NativeSelect
      label="Reads"
      value={metricChoice}
      onChange={(e) => onChange(e.currentTarget.value)}
      data={metrics.map((m) => ({ value: m, label: metricName(m) }))}
      w={240}
    />
  )
}

function SaveProblem({ problem, saveError, title }: { problem: string | null; saveError: unknown; title: string }) {
  return (
    <>
      {problem && (
        <Text size="sm" c="red" role="alert">
          {problem}
        </Text>
      )}
      {saveError !== undefined && saveError !== null && (
        <Alert color="red" role="alert" title={title}>
          {explainCommandFailure(saveError)}
        </Alert>
      )}
    </>
  )
}

function PickTapes({
  tapes,
  selection,
  metric,
  metrics,
  metricChoice,
  problem,
  saveError,
  onSelectionChange,
  onMetricChange,
}: {
  tapes: Schema<'TapeView'>[]
  selection: string
  metric: string | undefined
  metrics: string[]
  metricChoice: string
  problem: string | null
  saveError: unknown
  onSelectionChange: (selection: string) => void
  onMetricChange: (metric: string) => void
}) {
  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        No tapes picked: landings are plain distances. Pick the tape your club reads on, or distances only.
      </Text>
      <MetricPicker metric={metric} metrics={metrics} metricChoice={metricChoice} onChange={onMetricChange} />
      <TapeSelect tapes={tapes} selection={selection} keepLabel="Choose" onChange={onSelectionChange} />
      <SaveProblem problem={problem} saveError={saveError} title="Couldn't pick" />
    </Stack>
  )
}

function RepickTapes({
  current,
  tapes,
  selection,
  metric,
  metrics,
  metricChoice,
  reason,
  problem,
  saveError,
  onSelectionChange,
  onMetricChange,
  onReasonChange,
}: {
  current: DeclaredInstrument[]
  tapes: Schema<'TapeView'>[]
  selection: string
  metric: string | undefined
  metrics: string[]
  metricChoice: string
  reason: string
  problem: string | null
  saveError: unknown
  onSelectionChange: (selection: string) => void
  onMetricChange: (metric: string) => void
  onReasonChange: (reason: string) => void
}) {
  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        {current.length === 0
          ? 'Distances only: landings are plain distances.'
          : `${current.map((d) => `${d.instrument} on ${metricName(d.metric).toLowerCase()}`).join(', ')}.`}{' '}
        Changing the pick re-scores from the raw record; distances only clears every tape.
      </Text>
      <MetricPicker metric={metric} metrics={metrics} metricChoice={metricChoice} onChange={onMetricChange} />
      <TapeSelect tapes={tapes} selection={selection} keepLabel="Keep as is" onChange={onSelectionChange} />
      <TextInput label="Why the change" value={reason} onChange={(e) => onReasonChange(e.currentTarget.value)} />
      <SaveProblem problem={problem} saveError={saveError} title="Couldn't change" />
    </Stack>
  )
}

function MetricLine({ metric }: { metric: string }) {
  return (
    <Text size="sm" c="dimmed">
      Reads {metricName(metric)}.
    </Text>
  )
}
