// Test helpers for noUncheckedIndexedAccess (engineering-rigour.md WI-5):
// a missing value fails the test with a message saying what was missing,
// rather than a TypeError further on or a non-null assertion that hides it.

/** `value`, or a thrown error naming `what` when it is null or undefined. */
export function must<T>(value: T, what = 'value'): NonNullable<T> {
  if (value === undefined || value === null) throw new Error(`Expected ${what}, got ${String(value)}.`)
  return value
}

/** `list[index]`, or a thrown error when there is nothing there. */
export function at<T>(list: readonly T[], index: number): T {
  const value = list[index]
  if (value === undefined) throw new Error(`Expected an item at index ${index} of ${list.length}.`)
  return value
}
