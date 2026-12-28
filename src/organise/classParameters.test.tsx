import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Schema } from '../api/client'
import { ApiError } from '../api/errors'
import { renderApp } from '../test/app'
import {
  FakeEngine,
  type FakeClassPhase,
  type FakeCompetition,
  type FakeParameter,
  type FakePerson,
} from '../test/fakeEngine'
import { explainCommandFailure } from '../common/explainCommand'
import { isParameterFrozen } from './parameters'
import type { ClassParameter } from '../common/parameterLabels'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }

const PARAMS: FakeParameter[] = [
  { name: 'groupSize', kind: 'Number', unit: null, defaultValue: null, allowedValues: [], boundAt: 'CompetitionSetup' },
  {
    name: 'nlh',
    kind: 'Number',
    unit: 'm',
    defaultValue: { kind: 'Number', number: 60 },
    allowedValues: [
      { kind: 'Number', number: 60 },
      { kind: 'Number', number: 70 },
    ],
    boundAt: 'BeforeFlying',
  },
  {
    name: 'workingTime.B',
    kind: 'Number',
    unit: 's',
    defaultValue: { kind: 'Number', number: 600 },
    allowedValues: [],
    boundAt: 'PerRound',
  },
]

function engine(competition: Partial<FakeCompetition> = {}) {
  return new FakeEngine(pete, {
    competitions: [{ id: 'c-1', name: 'Club day', competitors: [], parameters: PARAMS, ...competition }],
  })
}

/** A drawn two-round phase, with workingTime.B bound to round 1 and round 2 left to its default. */
function enginePerRound({ round2State }: { round2State?: 'Complete' } = {}) {
  return engine({
    phase: {
      status: 'drawn',
      rounds: [
        { taskRef: 'F5J', groups: [] },
        { taskRef: 'F5J', groups: [], state: round2State },
      ],
    },
    parameterBindings: [
      {
        parameterName: 'workingTime.B',
        boundValue: { kind: 'Number', number: 420 },
        by: 'Pete',
        phaseOrdinal: 0,
        roundOrdinal: 1,
      },
    ],
  })
}

const LANDING_PHASE: FakeClassPhase = {
  tasks: [
    {
      code: 'F5J',
      name: 'Thermal duration',
      metrics: [{ name: 'landingDistance', kind: 'Number', unit: 'm' }],
      lookups: ['landingDistance'],
    },
  ],
}

const setupPath = '/competitions/c-1/organise'

describe('class parameters', () => {
  it('binds a number parameter with the organiser name on Save', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /bind-parameter'))
    expect(fake.calls.find((c) => c.path === '/bind-parameter')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      parameterName: 'groupSize',
      value: { kind: 'Number', number: 6 },
      by: 'Pete',
    })
  })

  it('offers allowed values as a choice', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value nlh' })
    await userEvent.selectOptions(within(group).getByRole('combobox', { name: 'nlh' }), '70')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /bind-parameter'))
    expect(fake.calls.find((c) => c.path === '/bind-parameter')?.body).toMatchObject({
      parameterName: 'nlh',
      value: { kind: 'Number', number: 70 },
    })
  })

  it('saves changed values and the capture policy together', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    await userEvent.click(screen.getByRole('radio', { name: 'Only competitors in this competition' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /bind-parameter'))
    expect(fake.commands).toContain('POST /configure-capture-policy')
    expect(fake.calls.find((c) => c.path === '/configure-capture-policy')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      policy: { mode: 'CompetitorsOnly', capturers: [] },
    })
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('shows a PerRound value for each drawn round, with the value each round uses', async () => {
    const fake = enginePerRound()
    renderApp({ respond: fake.respond, path: setupPath })

    const round1 = await screen.findByRole('group', { name: 'Value workingTime.B, round 1' })
    expect(within(round1).getByRole('textbox', { name: 'workingTime.B, round 1' })).toHaveValue('420')
    expect(within(round1).getByText('Set for this round.')).toBeInTheDocument()

    const round2 = screen.getByRole('group', { name: 'Value workingTime.B, round 2' })
    expect(within(round2).getByRole('textbox', { name: 'workingTime.B, round 2' })).toHaveValue('600')
    expect(within(round2).getByText('Using the class default, unless changed for this round.')).toBeInTheDocument()
  })

  it('binds a changed PerRound value to its round, and sends nothing for an unchanged one', async () => {
    const fake = enginePerRound()
    renderApp({ respond: fake.respond, path: setupPath })

    const round1 = await screen.findByRole('group', { name: 'Value workingTime.B, round 1' })
    const input = within(round1).getByRole('textbox', { name: 'workingTime.B, round 1' })
    await userEvent.clear(input)
    await userEvent.type(input, '450')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /bind-parameter'))
    const binds = fake.calls.filter((c) => c.path === '/bind-parameter')
    expect(binds.map((c) => c.body)).toEqual([
      {
        competitionRef: { value: 'c-1' },
        parameterName: 'workingTime.B',
        value: { kind: 'Number', number: 450 },
        by: 'Pete',
        phaseOrdinal: 0,
        roundOrdinal: 1,
      },
    ])
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    // The row settles to the re-read binding, not the draft.
    await waitFor(() =>
      expect(within(round1).getByRole('textbox', { name: 'workingTime.B, round 1' })).toHaveValue('450'),
    )
    // Bound drafts were cleared, so a second Save sends nothing.
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Saved.')
    expect(fake.calls.filter((c) => c.path === '/bind-parameter')).toHaveLength(1)
  })

  it('explains a per-round refusal against that round', async () => {
    const fake = enginePerRound()
    renderApp({ respond: fake.respond, path: setupPath })
    const round1 = await screen.findByRole('group', { name: 'Value workingTime.B, round 1' })
    const input = within(round1).getByRole('textbox', { name: 'workingTime.B, round 1' })
    await userEvent.clear(input)
    await userEvent.type(input, '450')
    // The round leaves Drawn before Save reaches the engine, which refuses the round-scoped bind.
    const round = fake.firstCompetition.phase?.rounds[0]
    if (round) round.state = 'Complete'
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await within(round1).findByRole('alert')).toHaveTextContent(/round is complete or annulled/)
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument()

    // Once the lock is read, the draft has no input to clear it: it isn't sent again.
    await waitFor(() => expect(within(round1).queryByRole('textbox')).not.toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(fake.calls.filter((c) => c.path === '/bind-parameter')).toHaveLength(1)
  })

  it('shows the value, with no input, for a round that has left Drawn', async () => {
    const fake = enginePerRound({ round2State: 'Complete' })
    renderApp({ respond: fake.respond, path: setupPath })

    const round2 = await screen.findByRole('group', { name: 'Value workingTime.B, round 2' })
    expect(within(round2).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(round2).getByText('600 s')).toBeInTheDocument()
    expect(within(round2).getByText('Using the class default.')).toBeInTheDocument()
    expect(within(round2).getByText(/can no longer be changed/)).toBeInTheDocument()
  })

  it('locks setup values after the draw is accepted', async () => {
    const fake = engine({ drawAccepted: true })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    expect(within(group).getByText(/can no longer be changed/)).toBeInTheDocument()
    expect(within(group).queryByRole('textbox')).not.toBeInTheDocument()
    // Never bound, and the class gives no default.
    expect(within(group).getByText('No value')).toBeInTheDocument()
    // Nothing is left to fill in, so nothing is marked required.
    expect(within(group).queryByRole('img', { name: 'Required field' })).not.toBeInTheDocument()
  })

  it('explains a frozen refusal in plain words', async () => {
    // A value is typed, then the draw is accepted before Save: the fake
    // refuses the bind as frozen.
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })
    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    fake.firstCompetition.phase = { status: 'accepted', rounds: [] }
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await within(group).findByRole('alert')).toHaveTextContent(/accepted, so setup values/)
  })

  it('lists setup and before-flying values still needing a choice, by label', async () => {
    const fake = engine({
      parameters: [
        { name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup', label: 'Pilots per group' },
        { name: 'nlh', kind: 'Number', boundAt: 'BeforeFlying', label: 'No-landing height' },
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const banner = await screen.findByRole('group', { name: 'Values still needed' })
    expect(banner).toHaveTextContent('Still to choose before the draw: Pilots per group')
    expect(banner).toHaveTextContent('scoring and results wait until they are bound: No-landing height')
  })

  it('shows no banner once every value has a binding or a default', async () => {
    const fake = engine({
      parameters: [
        { name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' },
        { name: 'nlh', kind: 'Number', defaultValue: { kind: 'Number', number: 60 }, boundAt: 'BeforeFlying' },
      ],
      parameterBindings: [{ parameterName: 'groupSize', boundValue: { kind: 'Number', number: 6 }, by: 'Pete' }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await screen.findByRole('group', { name: 'Value groupSize' })
    expect(screen.queryByRole('group', { name: 'Values still needed' })).toBeNull()
  })

  it('hides the warning while a missing value has a draft, reshowing when cleared', async () => {
    const fake = engine({
      parameters: [{ name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(await screen.findByRole('group', { name: 'Values still needed' })).toBeInTheDocument()

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    expect(screen.queryByRole('group', { name: 'Values still needed' })).toBeNull()

    await userEvent.clear(within(group).getByRole('textbox', { name: 'groupSize' }))
    expect(await screen.findByRole('group', { name: 'Values still needed' })).toBeInTheDocument()
  })
})

describe('parameter labels and descriptions', () => {
  it('names the field with the label and explains it with the description, binding by name', async () => {
    const fake = engine({
      parameters: [
        {
          name: 'groupSize',
          kind: 'Number',
          unit: null,
          defaultValue: null,
          allowedValues: [],
          boundAt: 'CompetitionSetup',
          label: 'Pilots per group',
          description: 'How many pilots fly together in each group. See rule 5.3.',
        },
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value Pilots per group' })
    expect(within(group).getByText('Pilots per group')).toBeInTheDocument()
    expect(within(group).getByText('How many pilots fly together in each group. See rule 5.3.')).toBeInTheDocument()
    await userEvent.type(within(group).getByRole('textbox', { name: 'Pilots per group' }), '6')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /bind-parameter'))
    expect(fake.calls.find((c) => c.path === '/bind-parameter')?.body).toMatchObject({
      parameterName: 'groupSize',
      value: { kind: 'Number', number: 6 },
    })
  })

  it('falls back to the name when the label is blank, with no help line', async () => {
    const fake = engine({
      parameters: [{ name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup', label: '   ', description: '  ' }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    expect(within(group).getByText('groupSize')).toBeInTheDocument()
  })

  it('shows the label with its help text', async () => {
    const fake = engine({
      parameters: [
        {
          name: 'nlh',
          kind: 'Number',
          unit: 'm',
          defaultValue: { kind: 'Number', number: 60 },
          allowedValues: [
            { kind: 'Number', number: 60 },
            { kind: 'Number', number: 70 },
          ],
          boundAt: 'BeforeFlying',
          label: 'No-landing height',
          description: 'Height bands score zero. See rule 7.1.',
        },
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value No-landing height' })
    expect(within(group).getByText('No-landing height')).toBeInTheDocument()
    expect(within(group).getByText('Height bands score zero. See rule 7.1.')).toBeInTheDocument()
    expect(within(group).getByText('Can be changed after the draw.')).toBeInTheDocument()
  })
})

describe('required markers', () => {
  it('stars fields with no class default as mandatory', async () => {
    const fake = engine({
      parameters: [{ name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    expect(within(group).getByRole('img', { name: 'Required field' })).toHaveTextContent('*')
  })

  it('leaves optional fields with a class default unstarred', async () => {
    const fake = engine({
      parameters: [
        {
          name: 'nlh',
          kind: 'Number',
          defaultValue: { kind: 'Number', number: 60 },
          boundAt: 'BeforeFlying',
        },
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value nlh' })
    expect(within(group).queryByRole('img', { name: 'Required field' })).toBeNull()
  })

  it('keeps the star once a mandatory field is bound', async () => {
    const fake = engine({
      parameters: [{ name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' }],
      parameterBindings: [{ parameterName: 'groupSize', boundValue: { kind: 'Number', number: 6 }, by: 'Pete' }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    expect(within(group).getByRole('textbox', { name: 'groupSize' })).toHaveValue('6')
    expect(within(group).getByRole('img', { name: 'Required field' })).toBeInTheDocument()
  })
})

describe('seed tapes', () => {
  it('picks a seeded tape on Save, copying its scale field-for-field', async () => {
    const fake = engine({ classPhase: LANDING_PHASE })
    renderApp({ respond: fake.respond, path: setupPath })

    const picker = await screen.findByRole('combobox', { name: 'Tape' })
    expect(screen.getByText('Reads Landing distance.')).toBeInTheDocument()
    await userEvent.selectOptions(picker, 'tape-nz-f3j-side')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /declare-instruments'))
    expect(fake.calls.find((c) => c.path === '/declare-instruments')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      instruments: [
        {
          instrument: 'NZ F3J side',
          metric: 'landingDistance',
          scale: {
            unit: 'm',
            marks: [
              { upTo: 1, reading: 50 },
              { upTo: 15, reading: 30 },
            ],
            offScaleReading: 0,
          },
        },
      ],
      by: 'Pete',
    })
  })

  it('confirms distances only on Save with an empty pick', async () => {
    const fake = engine({ classPhase: LANDING_PHASE })
    renderApp({ respond: fake.respond, path: setupPath })

    await screen.findByRole('combobox', { name: 'Tape' })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tape' }), 'none')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /declare-instruments'))
    expect(fake.calls.find((c) => c.path === '/declare-instruments')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      instruments: [],
      by: 'Pete',
    })
  })

  it('changes the pick on Save only with a reason', async () => {
    const fake = engine({
      classPhase: LANDING_PHASE,
      declaredInstruments: [
        {
          instrument: 'NZ F3J side',
          metric: 'landingDistance',
          scale: { unit: 'm', marks: [{ upTo: 1, reading: 50 }], offScaleReading: 0 },
        },
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(await screen.findByText(/NZ F3J side on landing distance/)).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tape' }), 'tape-measure')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/Say why you are changing/)).toBeInTheDocument()
    expect(fake.commands).not.toContain('POST /correct-instrument-declaration')

    await userEvent.type(screen.getByRole('textbox', { name: 'Why the change' }), 'Side B reads short')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /correct-instrument-declaration'))
    expect(fake.calls.find((c) => c.path === '/correct-instrument-declaration')?.body).toMatchObject({
      reason: 'Side B reads short',
      by: 'Pete',
      instruments: [{ instrument: 'Tape measure', metric: 'landingDistance' }],
    })

    // Saved: the pick and reason settle, so nothing is left to re-send.
    expect(await screen.findByText(/Tape measure on landing distance/)).toBeInTheDocument()
    expect(await screen.findByText('Saved.')).toHaveAttribute('role', 'status')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByRole('textbox', { name: 'Why the change' })).toHaveValue('')
    expect(fake.commands.filter((c) => c === 'POST /correct-instrument-declaration')).toHaveLength(1)
  })

  it('explains an engine refusal in plain words', async () => {
    const fake = engine({ classPhase: LANDING_PHASE, declareRefusal: 'tapeComposition.unitMismatch' })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Tape' }), 'tape-nz-f3j-side')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/cannot score this class/)).toBeInTheDocument()
  })

  it('repicks after the draw is accepted, with a reason, as the engine allows', async () => {
    const fake = engine({
      classPhase: LANDING_PHASE,
      declaredInstruments: [
        {
          instrument: 'NZ F3J side',
          metric: 'landingDistance',
          scale: { unit: 'm', marks: [{ upTo: 1, reading: 50 }], offScaleReading: 0 },
        },
      ],
      drawAccepted: true,
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Tape' }), 'tape-measure')
    expect(screen.queryByText(/tapes can no longer be changed/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/Say why you are changing/)).toBeInTheDocument()
    expect(fake.commands).not.toContain('POST /correct-instrument-declaration')

    await userEvent.type(screen.getByRole('textbox', { name: 'Why the change' }), 'Wrong side of the tape')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /correct-instrument-declaration'))
    expect(fake.calls.find((c) => c.path === '/correct-instrument-declaration')?.body).toMatchObject({
      reason: 'Wrong side of the tape',
      instruments: [{ instrument: 'Tape measure', metric: 'landingDistance' }],
    })
    expect(await screen.findByText(/Tape measure on landing distance/)).toBeInTheDocument()
    expect(await screen.findByText('Saved.')).toHaveAttribute('role', 'status')
  })

  it('explains a refused repick after the draw is accepted', async () => {
    const fake = engine({
      classPhase: LANDING_PHASE,
      declaredInstruments: [
        {
          instrument: 'NZ F3J side',
          metric: 'landingDistance',
          scale: { unit: 'm', marks: [{ upTo: 1, reading: 50 }], offScaleReading: 0 },
        },
      ],
      drawAccepted: true,
      declareRefusal: 'tapeComposition.unitMismatch',
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Tape' }), 'tape-measure')
    await userEvent.type(screen.getByRole('textbox', { name: 'Why the change' }), 'Wrong side of the tape')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/cannot score this class/)).toBeInTheDocument()
  })

  it('says so when the class scores no landing tables', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })
    expect(await screen.findByText(/no landing tables/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Tape' })).toBeNull()
  })
})

function refusing(fake: FakeEngine, path: string, status: number, code: string) {
  return async (request: Request) =>
    new URL(request.url).pathname === path
      ? new Response(JSON.stringify({ title: code, status }), {
          status,
          headers: { 'Content-Type': 'application/problem+json' },
        })
      : fake.respond(request)
}

describe('review fixes (class-parameters-and-instruments review, 2026-10-23)', () => {
  it('lets a re-read binding replace an untouched value, sending nothing back over it', async () => {
    const fake = engine({
      parameterBindings: [{ parameterName: 'groupSize', boundValue: { kind: 'Number', number: 6 }, by: 'Pete' }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    expect(within(group).getByRole('textbox', { name: 'groupSize' })).toHaveValue('6')
    // Another organiser rebinds while this page is open; this Save re-reads.
    fake.firstCompetition.parameterBindings = [
      ...(fake.firstCompetition.parameterBindings ?? []),
      { parameterName: 'groupSize', boundValue: { kind: 'Number', number: 8 }, by: 'Tama' },
    ]
    // A change enables Save (the unset policy is no longer a change): pick a
    // different policy so the re-read is triggered.
    await userEvent.click(screen.getByRole('radio', { name: 'Only competitors in this competition' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(within(group).getByRole('textbox', { name: 'groupSize' })).toHaveValue('8'))
    expect(fake.commands).not.toContain('POST /bind-parameter')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('settles a saved value to the re-read binding', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Saved.')).toHaveAttribute('role', 'status')

    fake.firstCompetition.parameterBindings = [
      ...(fake.firstCompetition.parameterBindings ?? []),
      { parameterName: 'groupSize', boundValue: { kind: 'Number', number: 8 }, by: 'Tama' },
    ]
    // A change enables Save (the unset policy is no longer a change): pick a
    // different policy so the re-read is triggered.
    await userEvent.click(screen.getByRole('radio', { name: 'Only competitors in this competition' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(within(group).getByRole('textbox', { name: 'groupSize' })).toHaveValue('8'))
    expect(fake.commands.filter((c) => c === 'POST /bind-parameter')).toHaveLength(1)
  })

  it('treats a whitespace-only value as blank, binding nothing', async () => {
    const fake = engine({
      parameters: [{ name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '   ')
    expect(screen.getByRole('group', { name: 'Values still needed' })).toBeInTheDocument()
    // A changed policy enables Save; the whitespace-only value binds nothing.
    await userEvent.click(screen.getByRole('radio', { name: 'Only competitors in this competition' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(fake.commands).toContain('POST /configure-capture-policy'))
    expect(fake.commands).not.toContain('POST /bind-parameter')
  })

  it('shows the unit, and what a blank keeps', async () => {
    const fake = engine({
      parameters: [
        {
          name: 'launchHeight',
          kind: 'Number',
          unit: 'm',
          defaultValue: { kind: 'Number', number: 60 },
          boundAt: 'BeforeFlying',
        },
        {
          name: 'nlh',
          kind: 'Number',
          unit: 'm',
          allowedValues: [
            { kind: 'Number', number: 60 },
            { kind: 'Number', number: 70 },
          ],
          boundAt: 'BeforeFlying',
        },
      ],
      parameterBindings: [{ parameterName: 'launchHeight', boundValue: { kind: 'Number', number: 65 }, by: 'Pete' }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const height = await screen.findByRole('group', { name: 'Value launchHeight' })
    expect(within(height).getByText('m')).toBeInTheDocument()
    expect(within(height).getByRole('textbox', { name: 'launchHeight' })).toHaveAttribute(
      'placeholder',
      'Blank keeps 65 m',
    )
    const nlh = screen.getByRole('group', { name: 'Value nlh' })
    expect(within(nlh).getByRole('option', { name: '70 m' })).toBeInTheDocument()
  })

  it('freezes setup values once any phase has an accepted draw, as the engine does', () => {
    const param = { name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' } as ClassParameter
    const competition = (statuses: string[]) =>
      ({ phases: statuses.map((status) => ({ draw: { status } })) }) as unknown as Schema<'Competition'>
    expect(isParameterFrozen(competition(['accepted', 'drawn']), param)).toBe(true)
    expect(isParameterFrozen(competition(['drawn']), param)).toBe(false)
    expect(isParameterFrozen(competition([]), param)).toBe(false)
  })

  it('explains a bind the engine forbids', async () => {
    const fake = engine()
    renderApp({ respond: refusing(fake, '/bind-parameter', 403, 'auth.forbidden'), path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await within(group).findByRole('alert')).toHaveTextContent(
      explainCommandFailure(new ApiError(403, 'auth.forbidden')),
    )
  })

  it('explains a value the class does not allow', async () => {
    const fake = engine()
    renderApp({
      respond: refusing(fake, '/bind-parameter', 400, 'competition.parameter.valueNotAllowed'),
      path: setupPath,
    })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await within(group).findByRole('alert')).toHaveTextContent(
      explainCommandFailure(new ApiError(400, 'competition.parameter.valueNotAllowed')),
    )
  })

  it('explains a tape change the engine forbids', async () => {
    const fake = engine({ classPhase: LANDING_PHASE })
    renderApp({ respond: refusing(fake, '/declare-instruments', 403, 'auth.forbidden'), path: setupPath })

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Tape' }), 'tape-nz-f3j-side')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      explainCommandFailure(new ApiError(403, 'auth.forbidden')),
    )
  })

  it('refuses a non-organiser bind, declaration and correction in the fake, as the engine does', async () => {
    const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
    const fake = new FakeEngine(tama, { competitions: [{ id: 'c-1', name: 'Club day', parameters: PARAMS }] })
    for (const [path, body] of [
      [
        '/bind-parameter',
        {
          competitionRef: { value: 'c-1' },
          parameterName: 'groupSize',
          value: { kind: 'Number', number: 6 },
          by: 'Tama',
        },
      ],
      ['/declare-instruments', { competitionRef: { value: 'c-1' }, instruments: [], by: 'Tama' }],
      [
        '/correct-instrument-declaration',
        { competitionRef: { value: 'c-1' }, instruments: [], reason: 'x', by: 'Tama' },
      ],
    ] as const) {
      const response = await fake.respond(
        new Request(`https://engine.test${path}`, { method: 'POST', body: JSON.stringify(body) }),
      )
      expect(response.status).toBe(403)
      expect(await response.json()).toMatchObject({ title: 'auth.forbidden' })
    }
    expect(fake.firstCompetition.parameterBindings ?? []).toHaveLength(0)
  })

  it('re-picking one metric keeps the tapes the other metrics read', async () => {
    const twoTables: FakeClassPhase = {
      tasks: [
        {
          code: 'T',
          name: 'Two tables',
          metrics: [
            { name: 'landingDistance', kind: 'Number', unit: 'm' },
            { name: 'spotDistance', kind: 'Number', unit: 'm' },
          ],
          lookups: ['landingDistance', 'spotDistance'],
        },
      ],
    }
    const scale = { unit: 'm', marks: [{ upTo: 1, reading: 50 }], offScaleReading: 0 }
    const fake = engine({
      classPhase: twoTables,
      declaredInstruments: [
        { instrument: 'NZ F3J side', metric: 'landingDistance', scale },
        { instrument: 'NZ F3J side', metric: 'spotDistance', scale },
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Reads' }), 'spotDistance')
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Tape' }), 'tape-measure')
    await userEvent.type(screen.getByRole('textbox', { name: 'Why the change' }), 'Spot tape swapped')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /correct-instrument-declaration'))
    expect(fake.calls.find((c) => c.path === '/correct-instrument-declaration')?.body).toMatchObject({
      instruments: [
        { instrument: 'NZ F3J side', metric: 'landingDistance' },
        { instrument: 'Tape measure', metric: 'spotDistance' },
      ],
    })
  })
})
