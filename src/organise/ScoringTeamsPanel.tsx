// The scoring teams: named sets of competitors with a team classification
// alongside the individual one (kanban/in-progress/scoring-teams.md WI-2).
// Defining, assigning and clearing stay editable at any time (no draw or
// finalisation gate); one team per competitor is enforced in the UX, and
// flipping a member's eligibility is a same-team assign with the opposite
// flag (WI-3).

import { Badge, Button, Checkbox, Group, NativeSelect, Stack, Switch, Text, TextInput, Title } from '@mantine/core'
import { useState } from 'react'
import type { Schema, Warning } from '../api/client'
import { isApiError } from '../api/errors'
import { ButtonLink } from '../shell/links'
import { livePhase } from './draw'
import { explainCommandFailure } from './explainCommand'
import {
  useAssignScoringTeamMembership,
  useClearScoringTeamMembership,
  useConfigureTeamClassification,
  useDefineScoringTeam,
  useProtectScoringTeam,
} from './queries'

type Competition = Schema<'Competition'>
type Roster = Schema<'CompetitionRosterView'>

export function ScoringTeamsPanel({
  competitionId,
  competition,
  roster,
  personName,
}: {
  competitionId: string
  competition: Competition
  roster: Roster
  personName: string | null
}) {
  const teams = [...(competition.scoringTeams ?? [])].sort((a, b) => a.name.localeCompare(b.name))

  return (
    <Stack gap="md">
      <div>
        <Title order={2} size="h3">
          Scoring teams
        </Title>
        <Text size="sm" c="dimmed">
          {teams.length === 0 ? 'None defined yet' : `${teams.length} ${teams.length === 1 ? 'team' : 'teams'}`}
        </Text>
      </div>

      {teams.length === 0 ? (
        <Text c="dimmed">No teams defined yet.</Text>
      ) : (
        <Stack gap="md" role="list" aria-label="Scoring teams">
          {teams.map((team) => (
            <ScoringTeamBlock
              key={team.id.value}
              competitionId={competitionId}
              competition={competition}
              roster={roster}
              team={team}
            />
          ))}
        </Stack>
      )}

      <DefineTeamForm competitionId={competitionId} />
      <ClassificationToggle competitionId={competitionId} competition={competition} personName={personName} />
    </Stack>
  )
}

function ScoringTeamBlock({
  competitionId,
  competition,
  roster,
  team,
}: {
  competitionId: string
  competition: Competition
  roster: Roster
  team: Schema<'ScoringTeam'>
}) {
  const [advisories, setAdvisories] = useState<Warning[] | null>(null)
  const [nothingToAdd, setNothingToAdd] = useState(false)
  const protect = useProtectScoringTeam(competitionId)
  const frozen = livePhase(competition) !== undefined
  const nameOf = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))
  const competitors = new Map((competition.competitors ?? []).map((competitor) => [competitor.id.value, competitor]))
  const memberships = (competition.scoringTeamMemberships ?? [])
    .filter((membership) => membership.teamRef.value === team.id.value)
    .sort(
      (a, b) =>
        (competitors.get(a.competitorRef.value)?.competitorNumber ?? 0) -
        (competitors.get(b.competitorRef.value)?.competitorNumber ?? 0),
    )

  // The stored link is the join: a group is this team's only because it says
  // so, never because it shares the team's name (team-protection-link D2).
  const linkedGroup = team.id.value
    ? (competition.protectionGroups ?? []).find(
        (group) => group.scoringTeamRef?.value === team.id.value,
      )
    : undefined
  const groupMemberships = linkedGroup
    ? (competition.protectionGroupMemberships ?? []).filter(
        (membership) => membership.groupRef.value === linkedGroup.id.value,
      )
    : []
  const groupMemberIds = new Set(groupMemberships.map((membership) => membership.competitorRef.value))
  const teamMemberIds = new Set(memberships.map((membership) => membership.competitorRef.value))

  // Counts and badges use live current members only. A withdrawn member is
  // skipped by the command, and a group member no longer on the team is the
  // reverse drift reported below.
  const liveMemberships = memberships.filter((membership) => {
    const competitor = competitors.get(membership.competitorRef.value)
    // A membership whose competitor is missing from /competition cannot be
    // assumed live: only a known, non-withdrawn competitor counts.
    return competitor !== undefined && competitor.withdrawnAt == null
  })
  const liveCount = liveMemberships.length
  const liveKeptApart = liveMemberships.filter((membership) =>
    groupMemberIds.has(membership.competitorRef.value),
  ).length
  const complete = liveCount > 0 && liveKeptApart === liveCount
  const stateLine =
    liveCount === 0
      ? 'No live members, so there is no one to keep apart.'
      : !linkedGroup
        ? 'Not kept apart in the draw yet.'
        : liveKeptApart < liveCount
          ? `Kept apart: ${liveKeptApart} of ${liveCount} live ${liveCount === 1 ? 'member' : 'members'}.`
          : liveCount === 1
            ? 'The live member is kept apart.'
            : `All ${liveCount} live members are kept apart.`
  const driftedMemberships = groupMemberships.filter(
    (membership) => !teamMemberIds.has(membership.competitorRef.value),
  )

  const nameFor = (competitorId: string) =>
    nameOf.get(competitorId) ?? `Competitor #${competitors.get(competitorId)?.competitorNumber ?? '?'}`
  const advisoryText = (warning: Warning) => {
    if (warning.code === 'protectScoringTeam.memberSkippedWithdrawn') {
      const subjectId = warning.subjects?.[0]?.id
      if (subjectId) return `${nameFor(subjectId)} has withdrawn, so was not kept apart.`
    }
    return warning.message
  }

  const pressProtect = () => {
    const completeBeforePress = complete
    setAdvisories(null)
    setNothingToAdd(false)
    protect.mutate(team.id, {
      onSuccess: (outcome) => {
        setAdvisories(outcome.warnings)
        setNothingToAdd(completeBeforePress)
      },
      onError: () => {
        setAdvisories(null)
        setNothingToAdd(false)
      },
    })
  }

  return (
    <Stack gap="xs" role="listitem" aria-label={team.name}>
      <Text fw={500}>{team.name}</Text>
      {memberships.length === 0 ? (
        <Text size="sm" c="dimmed">
          No one in this team yet.
        </Text>
      ) : (
        <>
          <Text size="sm" c="dimmed">
            {stateLine}
          </Text>
          <Stack gap={6} role="list" aria-label={`Members of ${team.name}`}>
            {memberships.map((membership) => {
              const competitorId = membership.competitorRef.value ?? ''
              const competitor = competitors.get(competitorId)
              const personName = nameOf.get(competitorId) ?? `Competitor #${competitor?.competitorNumber ?? '?'}`
              const label =
                nameOf.get(competitorId) !== undefined && competitor !== undefined
                  ? `${competitor.competitorNumber} ${personName}`
                  : personName
              return (
                <MemberRow
                  key={competitorId}
                  competitionId={competitionId}
                  competitorId={competitorId}
                  label={label}
                  personName={personName}
                  team={team}
                  contributes={membership.contributes}
                  withdrawn={competitor?.withdrawnAt != null}
                  keptApart={groupMemberIds.has(competitorId)}
                />
              )
            })}
          </Stack>
        </>
      )}
      {driftedMemberships.map((membership) => {
        const competitorId = membership.competitorRef.value ?? ''
        return (
          <Text key={competitorId} size="sm" c="dimmed">
            {nameFor(competitorId)} is kept apart but is no longer on the team.
          </Text>
        )
      })}
      <Group gap="xs" wrap="wrap" align="center">
        <Button
          size="compact-sm"
          variant="light"
          disabled={frozen}
          loading={protect.isPending}
          aria-label={`Keep this team apart in the draw — ${team.name}`}
          onClick={pressProtect}
        >
          Keep this team apart in the draw
        </Button>
        {frozen && (
          <>
            {/* Only keeping apart is frozen: team membership itself has no
                draw gate in the engine (scoring-teams review, 2026-10-23). */}
            <Text size="sm" c="dimmed">
              Keeping apart is frozen while a draw exists. To change who is kept apart, reject the draw first, then
              redraw.
            </Text>
            <ButtonLink
              to="/competitions/$competitionId/organise/draw"
              params={{ competitionId }}
              size="compact-sm"
              variant="light"
            >
              See the draw
            </ButtonLink>
          </>
        )}
      </Group>
      {nothingToAdd && complete && (
        <Text size="xs" c="dimmed" role="status">
          Nothing to add — every live member is already kept apart.
        </Text>
      )}
      {advisories?.map((warning) => (
        <Text key={`${warning.code}|${warning.subjects?.map((subject) => subject.id).join(',') ?? ''}`} size="sm">
          {advisoryText(warning)}
        </Text>
      ))}
      {protect.isError && (
        <Text size="xs" c="red" role="alert">
          {explainCommandFailure(protect.error)}
        </Text>
      )}
      <AssignMemberPicker competitionId={competitionId} competition={competition} roster={roster} team={team} />
    </Stack>
  )
}

function MemberRow({
  competitionId,
  competitorId,
  label,
  personName,
  team,
  contributes,
  withdrawn,
  keptApart,
}: {
  competitionId: string
  competitorId: string
  label: string
  personName: string
  team: Schema<'ScoringTeam'>
  contributes: boolean
  withdrawn: boolean
  keptApart: boolean
}) {
  const [confirming, setConfirming] = useState(false)
  const assign = useAssignScoringTeamMembership(competitionId)
  const clear = useClearScoringTeamMembership(competitionId)
  const flipLabel = contributes
    ? `Stop counting ${personName} toward ${team.name}`
    : `Count ${personName} toward ${team.name}`

  return (
    <Stack gap={2} role="listitem" aria-label={label}>
      <Group justify="space-between" wrap="wrap" gap="xs">
        <Group gap="xs" wrap="wrap">
          <Text size="sm">{label}</Text>
          <Badge color={contributes ? 'green' : 'gray'} variant="light">
            {contributes ? 'Counting' : 'Not counting'}
          </Badge>
          {withdrawn && (
            <Badge color="gray" variant="light">
              Withdrawn
            </Badge>
          )}
          {!withdrawn && (
            <Badge color={keptApart ? 'green' : 'gray'} variant="light">
              {keptApart ? 'Kept apart' : 'Not kept apart'}
            </Badge>
          )}
        </Group>
        {confirming ? (
          <Group gap={4} wrap="wrap">
            <Button
              size="compact-sm"
              color="red"
              loading={clear.isPending}
              aria-label={`Yes, clear ${personName} from ${team.name}`}
              onClick={() =>
                clear.mutate(
                  { value: competitorId },
                  { onSuccess: () => setConfirming(false) },
                )
              }
            >
              Yes, clear
            </Button>
            <Button size="compact-sm" variant="default" onClick={() => setConfirming(false)}>
              No
            </Button>
          </Group>
        ) : (
          <Group gap={4} wrap="wrap">
            {/* The engine refuses any assign for a withdrawn competitor, the
                same-team flip included (CompetitorNotWithdrawn runs first), so
                a withdrawn row offers only Clear: a structural refusal. */}
            {!withdrawn && (
              <Button
                size="compact-sm"
                variant="light"
                loading={assign.isPending}
                aria-label={flipLabel}
                onClick={() =>
                  assign.mutate({ competitorRef: { value: competitorId }, teamRef: team.id, contributes: !contributes })
                }
              >
                {contributes ? 'Stop counting' : 'Count'}
              </Button>
            )}
            <Button
              size="compact-sm"
              variant="light"
              color="red"
              aria-label={`Clear ${personName} from ${team.name}`}
              onClick={() => setConfirming(true)}
            >
              Clear
            </Button>
          </Group>
        )}
      </Group>
      {confirming && !clear.isError && (
        <Text size="xs" c="dimmed">
          Clear {personName} from {team.name}?
        </Text>
      )}
      {assign.isError && (
        <Text size="xs" c="red" role="alert">
          {explainCommandFailure(assign.error)}
        </Text>
      )}
      {clear.isError && (
        <Text size="xs" c="red" role="alert">
          {explainCommandFailure(clear.error)}
        </Text>
      )}
    </Stack>
  )
}

function AssignMemberPicker({
  competitionId,
  competition,
  roster,
  team,
}: {
  competitionId: string
  competition: Competition
  roster: Roster
  team: Schema<'ScoringTeam'>
}) {
  const assign = useAssignScoringTeamMembership(competitionId)
  const [choice, setChoice] = useState('')
  const [counts, setCounts] = useState(true)
  const nameOf = new Map(roster.entries.map((entry) => [entry.competitorRef.value, entry.name]))

  // One team per competitor: anyone holding any scoring-team membership is
  // never offered for another team, so the different-team assign is
  // unreachable from here. Withdrawn competitors are never offered either.
  const teamed = new Set(
    (competition.scoringTeamMemberships ?? []).map((membership) => membership.competitorRef.value),
  )
  const entered = competition.competitors ?? []
  const live = entered.filter((competitor) => !competitor.withdrawnAt)
  const offerable = live
    .filter((competitor) => !teamed.has(competitor.id.value))
    .sort((a, b) => a.competitorNumber - b.competitorNumber)

  if (offerable.length === 0) {
    // Say why no one is offered: no field yet, only withdrawals left, or
    // everyone already teamed.
    return (
      <Text size="sm" c="dimmed">
        {entered.length === 0
          ? 'No one is entered yet.'
          : live.length === 0
            ? 'Everyone entered has withdrawn.'
            : 'Everyone entered is already in a team.'}
      </Text>
    )
  }

  return (
    <Stack gap={4}>
      <NativeSelect
        label="Competitor"
        aria-label={`Competitor to add to ${team.name}`}
        value={choice}
        onChange={(event) => setChoice(event.currentTarget.value)}
        data={[
          { value: '', label: 'Choose…' },
          ...offerable.map((competitor) => ({
            value: competitor.id.value ?? '',
            label: nameOf.has(competitor.id.value)
              ? `${competitor.competitorNumber} ${nameOf.get(competitor.id.value)}`
              : `Competitor #${competitor.competitorNumber}`,
          })),
        ]}
      />
      <Checkbox
        label="Counts toward the team"
        checked={counts}
        onChange={(event) => setCounts(event.currentTarget.checked)}
      />
      <Group gap="xs">
        <Button
          size="compact-sm"
          disabled={!choice}
          loading={assign.isPending}
          aria-label={`Add to ${team.name}`}
          onClick={() =>
            assign.mutate(
              { competitorRef: { value: choice }, teamRef: team.id, contributes: counts },
              {
                onSuccess: () => {
                  setChoice('')
                  setCounts(true)
                },
              },
            )
          }
        >
          Add
        </Button>
      </Group>
      {assign.isError && (
        <Text size="xs" c="red" role="alert">
          {explainCommandFailure(assign.error)}
        </Text>
      )}
    </Stack>
  )
}

/** The define refusals that are about the name itself, shown against the field. */
const NAME_REFUSALS = new Set(['defineScoringTeam.nameBlank', 'defineScoringTeam.nameTaken'])

function DefineTeamForm({ competitionId }: { competitionId: string }) {
  const define = useDefineScoringTeam(competitionId)
  const [name, setName] = useState('')
  const failure = define.isError ? explainCommandFailure(define.error) : undefined
  const aboutName = define.isError && isApiError(define.error) && NAME_REFUSALS.has(define.error.code)

  return (
    <Stack gap="xs">
      <TextInput
        label="Team name"
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        error={aboutName ? failure : undefined}
        errorProps={{ role: 'alert' }}
      />
      <Group gap="xs">
        <Button loading={define.isPending} onClick={() => define.mutate(name, { onSuccess: () => setName('') })}>
          Add team
        </Button>
      </Group>
      {failure && !aboutName && (
        <Text size="xs" c="red" role="alert">
          {failure}
        </Text>
      )}
    </Stack>
  )
}

function ClassificationToggle({
  competitionId,
  competition,
  personName,
}: {
  competitionId: string
  competition: Competition
  personName: string | null
}) {
  const savedEnabled = competition.teamClassification?.enabled ?? false
  // A draft only once the organiser touches the switch; until then it shows
  // what the engine holds, so another organiser's change shows on refetch.
  const [draft, setDraft] = useState<boolean | null>(null)
  const enabled = draft ?? savedEnabled
  const [byName, setByName] = useState('')
  const [missingName, setMissingName] = useState(false)
  const configure = useConfigureTeamClassification(competitionId)

  const save = () => {
    const effectiveBy = (personName ?? byName).trim()
    if (!effectiveBy) {
      setMissingName(true)
      return
    }
    setMissingName(false)
    configure.mutate(
      { enabled, by: effectiveBy },
      {
        onSuccess: () => {
          setByName('')
          setDraft(null)
        },
      },
    )
  }

  return (
    <Stack gap="xs" align="flex-start">
      <Switch label="Team classification" checked={enabled} onChange={(event) => setDraft(event.currentTarget.checked)} />
      <Text size="sm" c="dimmed">
        Team results count alongside the individual standings. Turning classification off keeps what was recorded.
      </Text>
      {personName ? (
        <Text size="sm" c="dimmed">
          Recorded as {personName}.
        </Text>
      ) : (
        <TextInput
          label="Your name"
          value={byName}
          onChange={(event) => setByName(event.currentTarget.value)}
          w={240}
          error={missingName ? 'Give your name so the record shows who did this.' : undefined}
          errorProps={{ role: 'alert' }}
        />
      )}
      <Group gap="xs">
        <Button
          size="compact-sm"
          disabled={enabled === savedEnabled}
          loading={configure.isPending}
          onClick={save}
        >
          Save classification
        </Button>
      </Group>
      {configure.isSuccess && draft === null && (
        <Text size="xs" c="dimmed" role="status">
          Saved: team classification is {savedEnabled ? 'on' : 'off'}.
        </Text>
      )}
      {configure.isError && (
        <Text size="xs" c="red" role="alert">
          {explainCommandFailure(configure.error)}
        </Text>
      )}
    </Stack>
  )
}
