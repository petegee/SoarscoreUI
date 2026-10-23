// Focus in the capture and correction forms (engineering-rigour.md WI-1):
// both are real forms, so Enter (the phone keyboard's Go key) saves, and a
// failed save takes the scorer to the first field that needs fixing.

import type { KeyboardEvent } from 'react'

/**
 * Enter in a field that is never complete on its own (a flight number, a
 * time's minutes) moves to the next field instead of saving. A keyboard
 * still composing text keeps its Enter.
 */
export function nextOnEnter(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
  const form = event.currentTarget.form
  if (!form) return
  event.preventDefault()
  const fields = [...form.elements].filter(
    (el): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
      (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) &&
      !el.disabled &&
      el.type !== 'hidden',
  )
  const next = fields[fields.indexOf(event.currentTarget) + 1]
  // In a group of choices, the one chosen (or the first).
  const target =
    next instanceof HTMLInputElement && next.type === 'radio'
      ? (fields.find((el) => el instanceof HTMLInputElement && el.name === next.name && el.checked) ?? next)
      : next
  target?.focus()
}

/**
 * Focuses (and so scrolls to) the form's first field marked invalid. A
 * group of choices marked invalid takes focus on its chosen choice, or its
 * first.
 */
export function focusFirstInvalid(form: HTMLFormElement | null) {
  const invalid = form?.querySelector('[aria-invalid="true"]')
  if (!(invalid instanceof HTMLElement)) return
  if (
    invalid instanceof HTMLInputElement ||
    invalid instanceof HTMLSelectElement ||
    invalid instanceof HTMLTextAreaElement
  )
    return invalid.focus()
  const choice = invalid.querySelector('input:checked') ?? invalid.querySelector('input')
  if (choice instanceof HTMLElement) choice.focus()
}
