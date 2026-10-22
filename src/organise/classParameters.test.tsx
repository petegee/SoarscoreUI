import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../test/app'
import { FakeEngine, type FakePerson } from '../test/fakeEngine'

const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }

const PARAMS = [
  { name: 'groupSize', kind: 'Number' as const, unit: null, defaultValue: null, allowedValues: [], boundAt: 'CompetitionSetup' as const },
  { name: 'nlh', kind: 'Number' as const, unit: 'm', defaultValue: { kind: 'Number', number: 60 }, allowedValues: [{ kind: 'Number', number: 60 }, { kind: 'Number', number: 70 }], boundAt: 'BeforeFlying' as const },
  { name: 'workingTime.B', kind: 'Number' as const, unit: 's', defaultValue: { kind: 'Number', number: 600 }, allowedValues: [], boundAt: 'PerRound' as const },
]

function engine(competition: Record<string, unknown> = {}) {
  return new FakeEngine(pete, {
    competitions: [{ id: 'c-1', name: 'Club day', competitors: [], parameters: PARAMS as never, ...competition }],
  })
}

const LANDING_PHASE = {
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
    await userEvent.click(screen.getByRole('radio', { name: 'Organisers only' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(fake.commands).toContain('POST /bind-parameter'))
    expect(fake.commands).toContain('POST /configure-capture-policy')
    expect(fake.calls.find((c) => c.path === '/configure-capture-policy')?.body).toEqual({
      competitionRef: { value: 'c-1' },
      policy: { mode: 'OrganisersOnly', capturers: [] },
    })
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('notes PerRound values as the day’s running without inputs', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })
    expect(await screen.findByText(/chosen during the day/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Value workingTime.B' })).toBeNull()
  })

  it('locks setup values after the draw is accepted', async () => {
    const fake = engine({ drawAccepted: true })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    expect(within(group).getByText(/can no longer be changed/)).toBeInTheDocument()
    expect(within(group).getByRole('textbox', { name: 'groupSize' })).toBeDisabled()
  })

  it('hides Save & Draw once the draw is accepted, keeping Save', async () => {
    renderApp({ respond: engine({ drawAccepted: true }).respond, path: setupPath })

    await screen.findByRole('group', { name: 'Value groupSize' })
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save & Draw' })).toBeNull()
  })

  it('explains a frozen refusal in plain words', async () => {
    // A value is typed, then the draw is accepted before Save: the fake
    // refuses the bind as frozen.
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })
    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    fake.competitions[0].phase = { status: 'accepted', rounds: [] }
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await within(group).findByRole('alert')).toHaveTextContent(/accepted, so setup values/)
  })

  it('lists setup and before-flying values still needing a choice, by label', async () => {
    const fake = engine({
      parameters: [
        { name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup', label: 'Pilots per group' },
        { name: 'nlh', kind: 'Number', boundAt: 'BeforeFlying', label: 'No-landing height' },
      ] as never,
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const banner = await screen.findByRole('group', { name: 'Values still needed' })
    expect(banner).toHaveTextContent('Still to choose before the draw: Pilots per group')
    expect(banner).toHaveTextContent('scoring and results wait until they are bound: No-landing height')
    expect(screen.getByText(/Pilots per group.*before the draw can go ahead/)).toBeInTheDocument()
  })

  it('shows no banner once every value has a binding or a default', async () => {
    const fake = engine({
      parameters: [
        { name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' },
        { name: 'nlh', kind: 'Number', defaultValue: { kind: 'Number', number: 60 }, boundAt: 'BeforeFlying' },
      ] as never,
      parameterBindings: [{ parameterName: 'groupSize', boundValue: { kind: 'Number', number: 6 }, by: 'Pete' }],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    await screen.findByRole('group', { name: 'Value groupSize' })
    expect(screen.queryByRole('group', { name: 'Values still needed' })).toBeNull()
  })

  it('hides the warning while a missing value has a draft, reshowing when cleared', async () => {
    const fake = engine({
      parameters: [{ name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' } as never],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(await screen.findByRole('group', { name: 'Values still needed' })).toBeInTheDocument()
    expect(screen.getByText(/need choosing above \(groupSize\) before the draw can go ahead/)).toBeInTheDocument()

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
    await userEvent.type(within(group).getByRole('textbox', { name: 'groupSize' }), '6')
    expect(screen.queryByRole('group', { name: 'Values still needed' })).toBeNull()
    expect(screen.queryByText(/need choosing above/)).toBeNull()

    await userEvent.clear(within(group).getByRole('textbox', { name: 'groupSize' }))
    expect(await screen.findByRole('group', { name: 'Values still needed' })).toBeInTheDocument()
    expect(screen.getByText(/need choosing above \(groupSize\) before the draw can go ahead/)).toBeInTheDocument()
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
      ] as never,
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value groupSize' })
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
      parameters: [
        { name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup', label: '   ', description: '  ' } as never,
      ],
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
      ] as never,
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value nlh' })
    expect(within(group).getByText('No-landing height')).toBeInTheDocument()
    expect(within(group).getByText('Height bands score zero. See rule 7.1.')).toBeInTheDocument()
    expect(within(group).getByText('Can be changed after the draw.')).toBeInTheDocument()
  })
})

describe('required markers', () => {
  it('stars fields with no class default as mandatory', async () => {
    const fake = engine({
      parameters: [{ name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' } as never],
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
        } as never,
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    const group = await screen.findByRole('group', { name: 'Value nlh' })
    expect(within(group).queryByRole('img', { name: 'Required field' })).toBeNull()
  })

  it('keeps the star once a mandatory field is bound', async () => {
    const fake = engine({
      parameters: [{ name: 'groupSize', kind: 'Number', boundAt: 'CompetitionSetup' } as never],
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
    expect(screen.getByText('Reads landingDistance.')).toBeInTheDocument()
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
        { instrument: 'NZ F3J side', metric: 'landingDistance', scale: { unit: 'm', marks: [{ upTo: 1, reading: 50 }], offScaleReading: 0 } },
      ],
    })
    renderApp({ respond: fake.respond, path: setupPath })

    expect(await screen.findByText(/NZ F3J side on landingDistance/)).toBeInTheDocument()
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
    expect(await screen.findByText(/Tape measure on landingDistance/)).toBeInTheDocument()
    expect(await screen.findByRole('status')).toHaveTextContent('Saved.')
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

  it('locks the tapes once the draw is accepted', async () => {
    renderApp({
      respond: engine({
        classPhase: LANDING_PHASE,
        declaredInstruments: [
          { instrument: 'NZ F3J side', metric: 'landingDistance', scale: { unit: 'm', marks: [{ upTo: 1, reading: 50 }], offScaleReading: 0 } },
        ],
        drawAccepted: true,
      }).respond,
      path: setupPath,
    })

    const tape = await screen.findByRole('textbox', { name: 'Tape' })
    expect(tape).toBeDisabled()
    expect(tape).toHaveValue('NZ F3J side on landingDistance')
    expect(screen.getByText(/tapes can no longer be changed/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Tape' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save & Draw' })).toBeNull()
  })

  it('says so when the class scores no landing tables', async () => {
    const fake = engine()
    renderApp({ respond: fake.respond, path: setupPath })
    expect(await screen.findByText(/no landing tables/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Tape' })).toBeNull()
  })
})
