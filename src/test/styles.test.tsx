// index.css (engineering-rigour.md WI-1).
//
// Touch targets: on a touch screen the controls
// a scorer taps are at least 44px tall; a mouse keeps Mantine's sizes. jsdom
// lays nothing out and matches no pointer media, so this checks the
// mechanism instead: the coarse-pointer rules in index.css, and that the
// capture form's controls carry the Mantine classes those rules size.

import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import indexCss from '../index.css?raw'
import { renderApp } from './app'
import { FakeEngine, type FakePerson } from './fakeEngine'

/** index.css's rules as jsdom parses them: the coarse-pointer ones, and the rest. */
function rules() {
  const style = document.createElement('style')
  style.textContent = indexCss
  document.head.append(style)
  const sheet = style.sheet
  style.remove()
  if (!sheet) throw new Error('index.css did not parse')
  const all = [...sheet.cssRules]
  const coarse = all.filter(
    (r): r is CSSMediaRule => r instanceof CSSMediaRule && r.conditionText === '(pointer: coarse)',
  )
  expect(coarse).toHaveLength(1)
  const style_ = (rule: CSSRule) => (rule instanceof CSSStyleRule ? [rule] : [])
  return { coarse: [...(coarse[0]?.cssRules ?? [])].flatMap(style_), elsewhere: all.flatMap(style_) }
}

/** The declaration `property` gets from the first rule naming `selector`. */
function declared(list: CSSStyleRule[], selector: string, property: string): string {
  const rule = list.find((r) => r.selectorText.split(',').some((s) => s.trim() === selector))
  return rule?.style.getPropertyValue(property).trim() ?? ''
}

describe('touch targets', () => {
  it('sizes buttons, inputs, flag choices and menu items to 44px under a coarse pointer only', () => {
    const { coarse, elsewhere } = rules()
    for (const size of ['xs', 'sm', 'md', 'compact-xs', 'compact-sm', 'compact-md', 'compact-lg', 'compact-xl'])
      expect(declared(coarse, 'body .mantine-Button-root', `--button-height-${size}`), size).toBe('44px')
    for (const input of ['TextInput', 'NativeSelect', 'NumberInput', 'Select'])
      for (const size of ['xs', 'sm', 'md'])
        expect(declared(coarse, `body .mantine-${input}-wrapper`, `--input-height-${size}`), input).toBe('44px')
    expect(declared(coarse, 'body .mantine-Button-root', 'min-width')).toBe('44px')
    expect(declared(coarse, 'body .mantine-SegmentedControl-label', 'min-height')).toBe('44px')
    expect(declared(coarse, 'body .mantine-Menu-item', 'min-height')).toBe('44px')
    expect(declared(coarse, 'body .person-pick', 'min-height')).toBe('44px')

    // A mouse keeps Mantine's density: nothing outside the media query resizes them.
    expect(elsewhere.filter((r) => /\.mantine-[A-Za-z]+-/.test(r.selectorText))).toEqual([])
  })

  it('gives the capture form’s controls the classes those rules size', async () => {
    const pete: FakePerson = { id: 'p-pete', name: 'Pete', email: 'pete@example.org', roles: ['Organiser'] }
    const tama: FakePerson = { id: 'p-tama', name: 'Tama', email: 'tama@example.org', roles: ['Competitor'] }
    const aroha: FakePerson = { id: 'p-aroha', name: 'Aroha', email: 'aroha@example.org', roles: [] }
    const fake = new FakeEngine(pete, {
      people: [tama, aroha],
      competitions: [
        {
          id: 'c-1',
          name: 'Club day',
          competitors: [tama, aroha].map((p, i) => ({
            id: `k-${p.name.toLowerCase()}`,
            personId: p.id,
            number: i + 1,
            withdrawnAt: null,
          })),
          phase: { status: 'accepted', rounds: [{ taskRef: 'F5J', groups: [['k-tama', 'k-aroha']] }] },
        },
      ],
    })
    renderApp({ respond: fake.respond, path: '/competitions/c-1/score/0/1/1/k-tama' })

    const flight = within(await screen.findByRole('group', { name: 'Flight 1' }))
    expect(screen.getByRole('button', { name: 'Save' })).toHaveClass('mantine-Button-root')
    expect(screen.getByRole('button', { name: 'Add a flight' })).toHaveClass('mantine-Button-root')
    expect(flight.getByRole('textbox', { name: 'Flight time (min)' }).parentElement).toHaveClass(
      'mantine-TextInput-wrapper',
    )
    const yes = within(flight.getByRole('radiogroup', { name: 'Touched by competitor' })).getByRole('radio', {
      name: 'Yes',
    })
    if (!(yes instanceof HTMLInputElement)) throw new Error('the flag choice is not an input')
    expect(yes.labels?.[0]).toHaveClass('mantine-SegmentedControl-label')
  })
})

describe('both colour schemes', () => {
  it('hovers a person pick in a shade that follows the scheme', () => {
    const { elsewhere } = rules()
    expect(declared(elsewhere, '.person-pick:hover', 'background-color')).toBe('var(--mantine-color-default-hover)')
    // A plain button keeps the page's text colour, not the browser's own.
    expect(declared(elsewhere, '.person-pick', 'color')).toBe('inherit')
  })
})

describe('the capture form’s Save on a phone (score-form-save-reach.md WI-3)', () => {
  const narrow = () => {
    const style = document.createElement('style')
    style.textContent = indexCss
    document.head.append(style)
    const all = [...(style.sheet?.cssRules ?? [])]
    style.remove()
    return all
      .filter((r): r is CSSMediaRule => r instanceof CSSMediaRule && r.conditionText === '(max-width: 47.99em)')
      .flatMap((r) => [...r.cssRules].filter((inner) => inner instanceof CSSStyleRule))
  }

  it('sticks above the bottom tab bar', () => {
    expect(declared(narrow(), '.save-bar', 'position')).toBe('sticky')
    expect(declared(narrow(), '.save-bar', 'bottom')).toBe('var(--app-shell-footer-offset, 0rem)')
  })

  it('leaves room under a whole field, and a refusal, when they are scrolled to', () => {
    const rule = narrow().find((r) => r.selectorText.startsWith('.capture-form'))
    for (const target of ['.mantine-InputWrapper-root', '.flag-field', '.clear-of-save'])
      expect(rule?.selectorText).toContain(target)
    expect(rule?.style.getPropertyValue('scroll-margin-bottom')).toContain('--app-shell-footer-offset')
  })
})

describe('spacing (shared-status-and-headings.md WI-4)', () => {
  it('names a step of the theme’s scale, never a number of pixels', () => {
    const sources = import.meta.glob<string>(['../**/*.tsx', '!../**/*.test.tsx'], {
      query: '?raw',
      import: 'default',
      eager: true,
    })
    // A bare number, one in a ternary or a breakpoint object, or a `px` string.
    const pixels =
      /\b(gap|spacing|verticalSpacing|horizontalSpacing|[mp][trblxy]?)=(\{[^}\n]*(?<![\w'])[1-9]\d*(?![\w'])|"\d+px")/
    expect(Object.keys(sources).length).toBeGreaterThan(50)
    expect(Object.entries(sources).flatMap(([file, text]) => (pixels.test(text) ? [file] : []))).toEqual([])
  })
})
