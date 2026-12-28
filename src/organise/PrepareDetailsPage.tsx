// Set up · Details & settings (director-prepare-and-draw.md WI-2): the
// competition's class values, landing tapes, capture policy and back-to-back
// choice, on one settings page with one Save. Class values, tapes and the two
// policies are drafts until Save sends them — one command per changed setting
// (law 5 settings exception, LADR-0001) — and any refusal shows against its own
// setting. The field and the teams have their own pages
// (PrepareFieldPage, PrepareTeamsPage); the draw is its own section.

import { Button, Divider, Group, Stack, Text, TextInput } from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { useState } from 'react'
import type { Schema } from '../api/client'
import { useEngine } from '../api/engine'
import { queryKeys, useCompetitionRecord, useRoster } from '../common/queries'
import type { ClassParameter } from '../common/parameterLabels'
import { usePerson } from '../session/person'
import { isOrganiser } from '../shell/access'
import { LoadFailed, OrganisersOnly, PageLoader } from '../shell/notices'
import { usePageTitle } from '../shell/pageTitle'
import { BackToBackPanel } from './BackToBackPanel'
import { CapturePolicyPanel, type Listed } from './CapturePolicyPanel'
import { isAccepted, livePhase } from './draw'
import { NextStep } from './NextStep'
import {
  changedRoundValues,
  initialInput,
  inputProblem,
  isParameterFrozen,
  setupParameters,
  toMeasuredInput,
  type MeasuredValue,
} from './parameters'
import { ParametersPanel } from './ParametersPanel'
import { useTapes } from './queries'
import { asDeclaredInstrument, landingMetrics } from './tapes'
import { TapesPanel } from './TapesPanel'
import { PageTitle } from '../shell/headings'

type Competition = Schema<'Competition'>
type Mode = Schema<'CapturePolicyMode'>
type PersonId = Schema<'PersonId'>
type DeclaredInstrument = Schema<'DeclaredInstrument'>

function ids(personIds: readonly PersonId[]): string[] {
  return personIds.map((id) => id.value ?? '').sort()
}

export function PrepareDetailsPage() {
  const { competitionId } = useParams({ strict: false })
  const person = usePerson()
  usePageTitle('Details & settings')
  if (!isOrganiser(person)) return <OrganisersOnly />
  return (
    <Stack gap="lg">
      <PrepareDetails competitionId={competitionId ?? ''} personName={person.name} />
    </Stack>
  )
}

function PrepareDetails({ competitionId, personName }: { competitionId: string; personName: string | null }) {
  const record = useCompetitionRecord(competitionId)
  const roster = useRoster(competitionId)

  if (record.isError) return <LoadFailed error={record.error} onRetry={() => void record.refetch()} />
  if (roster.isError) return <LoadFailed error={roster.error} onRetry={() => void roster.refetch()} />
  if (record.isPending || roster.isPending) return <PageLoader label="Loading the details…" />

  return (
    <DetailsForm
      competitionId={competitionId}
      competition={record.data.competition}
      roster={roster.data}
      personName={personName}
    />
  )
}

interface ParamOp {
  /** The draft's key: the parameter's name, or its `roundDraftKey` for a round. */
  key: string
  param: ClassParameter
  value: MeasuredValue
  phaseOrdinal?: number
  roundOrdinal?: number
}

function DetailsForm({
  competitionId,
  competition,
  roster,
  personName,
}: {
  competitionId: string
  competition: Competition
  roster: Schema<'CompetitionRosterView'>
  personName: string | null
}) {
  const engine = useEngine()
  const queryClient = useQueryClient()
  const tapesCatalogue = useTapes()

  // Parameter drafts live here, keyed by name and by `roundDraftKey`. Only
  // what the organiser typed is held; an untouched row reads the server's
  // value at render, so a re-read never leaves a stale copy that Save would
  // send back over another organiser's binding (law 7). Nothing else reads
  // them: the draw page reads the server's record.
  const [paramDrafts, setParamDrafts] = useState<Record<string, string>>({})

  const params = setupParameters(competition)
  const metrics = landingMetrics(competition)
  const declared = competition.declaredInstruments?.instruments ?? null
  const tapesApply = metrics.length > 0
  const savedPolicy = competition.capturePolicy ?? null
  const savedBackToBack = competition.allowBackToBacks ?? false
  const phase = livePhase(competition)
  const drawAccepted = phase !== undefined && isAccepted(phase)
  const backToBackFrozen = phase !== undefined

  const [tapeSelection, setTapeSelection] = useState('')
  const [tapeMetric, setTapeMetric] = useState(metrics[0] ?? '')
  const [tapeReason, setTapeReason] = useState('')
  // The engine reads an unset policy as Organisers-only (the safe default,
  // Competition.cs "Null … evaluates as OrganisersOnly"; CLAUDE.md glossary),
  // so the panel starts on that reading, not a wider one.
  const [policyMode, setPolicyMode] = useState<Mode>(savedPolicy?.mode ?? 'OrganisersOnly')
  const [listed, setListed] = useState<Listed[]>(() => (savedPolicy?.capturers ?? []).map((id) => ({ id })))
  const [preventBackToBack, setPreventBackToBack] = useState(!savedBackToBack)
  const [byName, setByName] = useState('')
  const [problems, setProblems] = useState<{
    params: Record<string, string>
    tape: string | null
    byName: string | null
  }>({
    params: {},
    tape: null,
    byName: null,
  })
  const [saveErrors, setSaveErrors] = useState<{
    params: Record<string, unknown>
    tapes: unknown
    policy: unknown
    backToBack: unknown
  }>({
    params: {},
    tapes: null,
    policy: null,
    backToBack: null,
  })
  const [saving, setSaving] = useState(false)
  const [savedOk, setSavedOk] = useState(false)

  const initialOf = (param: ClassParameter) => initialInput(competition, param)
  const changedParams = params
    .filter((param) => !isParameterFrozen(competition, param))
    .map((param) => ({
      key: param.name,
      param,
      typed: paramDrafts[param.name] ?? initialOf(param),
      phaseOrdinal: undefined,
      roundOrdinal: undefined,
    }))
    .filter(({ param, typed }) => typed.trim() !== '' && typed !== initialOf(param))
  // Per-round values bind with the round's ordinals (law 5): one command each.
  const changedRounds = changedRoundValues(competition, paramDrafts)
  const paramSaves = [...changedParams, ...changedRounds]

  const effectiveMetric = metrics.length === 1 ? metrics[0] : tapeMetric || metrics[0]
  // Tapes have no draw gate (the engine has none; owner, 2026-10-23).
  const tapeDirty =
    tapesApply && tapeSelection !== '' && !(declared !== null && tapeSelection === 'none' && declared.length === 0)

  const capturers = policyMode === 'AllowList' ? listed.map((person) => person.id) : []
  // An unset policy reads as Organisers-only above, so it is unchanged until
  // the organiser picks something else: an untouched policy sends nothing.
  const savedMode: Mode = savedPolicy ? savedPolicy.mode : 'OrganisersOnly'
  const savedCapturers = savedPolicy ? ids(savedPolicy.capturers) : []
  const policyDirty = !drawAccepted && (savedMode !== policyMode || savedCapturers.join() !== ids(capturers).join())

  // Prevented until changed (the engine default): the draft disagrees with
  // what is saved. Frozen once a draw exists — the policy shapes only the
  // next generated draw.
  const backToBackDirty = !backToBackFrozen && savedBackToBack === preventBackToBack

  const dirty = paramSaves.length > 0 || tapeDirty || policyDirty || backToBackDirty
  const needsAttribution = paramSaves.length > 0 || tapeDirty || backToBackDirty

  const touch = () => setSavedOk(false)

  const runSave = async (): Promise<void> => {
    const paramProblems: Record<string, string> = {}
    for (const { key, param, typed } of paramSaves) {
      const problem = inputProblem(param, typed)
      if (problem) paramProblems[key] = problem
    }
    const tapeProblem =
      tapeDirty && declared !== null && !tapeReason.trim() ? 'Say why you are changing the tapes.' : null
    const effectiveBy = (personName ?? byName).trim()
    const byProblem = needsAttribution && !effectiveBy ? 'Give your name so the record shows who did this.' : null
    setProblems({ params: paramProblems, tape: tapeProblem, byName: byProblem })
    if (Object.keys(paramProblems).length > 0 || tapeProblem || byProblem) return

    const binds: ParamOp[] = []
    for (const { key, param, typed, phaseOrdinal, roundOrdinal } of paramSaves) {
      const value = toMeasuredInput(param, typed)
      if (value !== undefined && value !== 'invalid') binds.push({ key, param, value, phaseOrdinal, roundOrdinal })
    }
    let tapeOp: { kind: 'declare' | 'correct'; instruments: DeclaredInstrument[] } | null = null
    if (tapeDirty) {
      const instruments =
        tapeSelection === 'none'
          ? []
          : (() => {
              const picked = tapesCatalogue.data?.find((t) => t.key === tapeSelection)
              if (!picked || !effectiveMetric) return null
              // A correction replaces the whole set: keep the tapes other
              // metrics read, swapping only the chosen metric's.
              const others = (declared ?? []).filter((d) => d.metric !== effectiveMetric)
              return [...others, asDeclaredInstrument(picked, effectiveMetric)]
            })()
      if (instruments !== null) tapeOp = { kind: declared === null ? 'declare' : 'correct', instruments }
    }

    setSaveErrors({ params: {}, tapes: null, policy: null, backToBack: null })
    const paramErrors: Record<string, unknown> = {}
    const boundNames: string[] = []
    let ok = true
    for (const { key, param, value, phaseOrdinal, roundOrdinal } of binds) {
      try {
        await engine.command('/bind-parameter', {
          competitionRef: { value: competitionId },
          parameterName: param.name,
          value,
          by: effectiveBy,
          phaseOrdinal,
          roundOrdinal,
        })
        boundNames.push(key)
      } catch (error) {
        paramErrors[key] = error
        ok = false
      }
    }
    let tapesError: unknown = null
    if (tapeOp) {
      try {
        if (tapeOp.kind === 'declare') {
          await engine.command('/declare-instruments', {
            competitionRef: { value: competitionId },
            instruments: tapeOp.instruments,
            by: effectiveBy,
          })
        } else {
          await engine.command('/correct-instrument-declaration', {
            competitionRef: { value: competitionId },
            instruments: tapeOp.instruments,
            reason: tapeReason.trim(),
            by: effectiveBy,
          })
        }
        // Saved: the pick and its reason settle back to "keep as is", so
        // the page reads clean and a second Save can't re-send them with a
        // stale reason (class-parameters-and-instruments browser check,
        // 2026-10-23).
        setTapeSelection('')
        setTapeReason('')
      } catch (error) {
        tapesError = error
        ok = false
      }
    }
    let policyError: unknown = null
    if (policyDirty) {
      try {
        await engine.command('/configure-capture-policy', {
          competitionRef: { value: competitionId },
          policy: { mode: policyMode, capturers },
        })
      } catch (error) {
        policyError = error
        ok = false
      }
    }
    let backToBackError: unknown = null
    if (backToBackDirty) {
      try {
        await engine.command('/configure-back-to-back-policy', {
          competitionRef: { value: competitionId },
          allowBackToBacks: !preventBackToBack,
          by: effectiveBy,
        })
      } catch (error) {
        backToBackError = error
        ok = false
      }
    }
    setSaveErrors({ params: paramErrors, tapes: tapesError, policy: policyError, backToBack: backToBackError })
    if (binds.length > 0 || tapeOp || policyDirty || backToBackDirty) {
      // Re-read what was touched (law 7), so saved rows settle to clean.
      await queryClient.invalidateQueries({ queryKey: queryKeys.competition(competitionId) })
      // Bound rows now read the re-read binding, not the draft.
      if (boundNames.length > 0) {
        setParamDrafts((drafts) =>
          Object.fromEntries(Object.entries(drafts).filter(([name]) => !boundNames.includes(name))),
        )
      }
      if (policyDirty && policyError === null) {
        // The competition list carries the policy too: it decides who sees Score.
        await queryClient.invalidateQueries({ queryKey: queryKeys.competitions })
      }
    }
    if (ok) setSavedOk(true)
  }

  const save = async () => {
    if (saving) return
    setSaving(true)
    try {
      await runSave()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Stack gap="xl">
      <PageTitle>Details &amp; settings</PageTitle>
      <ParametersPanel
        competition={competition}
        drafts={paramDrafts}
        problems={problems.params}
        saveErrors={saveErrors.params}
        onChange={(name, value) => {
          touch()
          setParamDrafts((drafts) => ({ ...drafts, [name]: value }))
        }}
      />
      <Divider />
      <TapesPanel
        competition={competition}
        selection={tapeSelection}
        metricChoice={tapeMetric}
        reason={tapeReason}
        problem={problems.tape}
        saveError={saveErrors.tapes}
        onSelectionChange={(selection) => {
          touch()
          setTapeSelection(selection)
        }}
        onMetricChange={(metric) => {
          touch()
          setTapeMetric(metric)
        }}
        onReasonChange={(reason) => {
          touch()
          setTapeReason(reason)
        }}
      />
      <Divider />
      <CapturePolicyPanel
        competition={competition}
        roster={roster}
        mode={policyMode}
        listed={listed}
        saveError={saveErrors.policy}
        onModeChange={(mode) => {
          touch()
          setPolicyMode(mode)
        }}
        onListedChange={(next) => {
          touch()
          setListed(next)
        }}
      />
      <Divider />
      <BackToBackPanel
        competition={competition}
        prevent={preventBackToBack}
        saveError={saveErrors.backToBack}
        onChange={(prevent) => {
          touch()
          setPreventBackToBack(prevent)
        }}
      />
      <Divider />
      <Stack gap="xs" align="flex-start">
        {personName
          ? (params.length > 0 || tapesApply || !backToBackFrozen) && (
              <Text size="sm" c="dimmed">
                Recorded as {personName}.
              </Text>
            )
          : (params.length > 0 || tapesApply || !backToBackFrozen) && (
              <TextInput label="Your name" value={byName} onChange={(e) => setByName(e.currentTarget.value)} w={240} />
            )}
        {problems.byName && (
          <Text size="sm" c="red" role="alert">
            {problems.byName}
          </Text>
        )}
        <Group gap="sm">
          <Button disabled={!dirty || saving} loading={saving} onClick={() => void save()}>
            Save
          </Button>
          {savedOk && !dirty && (
            <Text size="sm" c="dimmed" role="status">
              Saved.
            </Text>
          )}
          {dirty && !saving && (
            <Text size="sm" c="dimmed">
              Unsaved changes are lost if you leave this page.
            </Text>
          )}
        </Group>
        <NextStep after="organise" />
      </Stack>
    </Stack>
  )
}
