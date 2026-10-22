# Story — Multiple languages (internationalisation)

**Status:** Backlog · **Raised:** 2026-10-22 (owner request)

## What

Let the UI be shown in more than one language, with the machinery that makes
adding a language a translation job and not a code change:

- every piece of UI text we own moves out of components into per-language
  message catalogues;
- the signed-in person's language is chosen (browser preference, overridable
  and remembered), applied to text, dates, times and numbers, and reflected on
  `<html lang>`;
- English (`en`) is the source language and the fallback; a second language
  proves the machinery;
- missing keys, unused keys and hard-coded strings are caught in CI.

## Why it matters

Radio-control soaring is international, and a club's scorers and pilots do not
all read English first. Scorers work on phones, quickly and outdoors, where
reading a second language is slow and error-prone. Doing this early is cheap:
59 `.tsx` files today, and every new story adds more literals to extract.

## Decisions (owner, 2026-10-22)

- **Engine text, phased.** Phase 1 (this story): translate only text the UI
  owns. Show engine text (class labels, `ApiError.detail`) as received, and
  look up our own message by `ApiError.code`, falling back to `detail`.
  Phase 2: ask SoarScore2 to localise class labels via the hand-over in
  `kanban/blocked/ss_localised-class-labels.md`. No client translation table
  (law 4); the UI stories wait on that hand-over, not this one.
- **Preference** in browser `localStorage`, defaulting from
  `navigator.languages`, overridable by a switcher. No engine change.
- **Library:** `i18next` with `react-i18next`. Check current docs (context7)
  for versions. WI-1 still records it in a LADR (needs owner approval to add
  under `docs/`).
- **Right-to-left is out of scope for v1.** Record in `deferred-decisions.md`;
  use logical CSS properties in new styling so it stays possible.

## Still to settle

- **Which language comes second**, and who translates and reviews it. Scoring
  terms such as "reflight" and "task-round" need domain-aware translators.

## Approach (best practice, to be refined into work items)

**Library.** `i18next` with `react-i18next` (typed keys, plurals via
`Intl.PluralRules`, lazy-loaded namespaces); `react-intl` was the considered
alternative.

**Messages.**
- Keys are stable and semantic, namespaced by area to match `src/`
  (`shell`, `competitions`, `organise`, `score`, `results`, `errors`), never
  the English text.
- Whole sentences, never concatenated fragments. Variables use named
  placeholders (`{{count}}`, `{{name}}`), so translators can reorder.
- Plurals and gender use the library's plural forms, not `n === 1 ? ... : ...`.
  English has two plural forms, others up to six.
- Add translator-facing context for ambiguous terms (a description per key).
- TypeScript types the keys from the English catalogue, so a typo fails
  `tsc`.

**Formatting.** Never hand-format. Use `Intl.*` with the active locale for
dates, times, numbers, lists and relative time.
- Replace the hard-coded `'en-NZ'` in `src/shell/formatScore.ts` and the
  `undefined` locales in `src/results/text.ts`, `ResultsHome.tsx`,
  `competitions/dates.ts` and `organise/eventHistory.ts` with the active
  locale. `formatScore`'s rule stays (at most 2 decimals, never padded, no
  grouping: `results-and-standings.md` D1); only the decimal mark follows the
  locale. Scores remain display-only (law 3).
- Sorting that people read (`localeCompare` across `src/`) takes the active
  locale and `numeric: true` where competitor numbers or names mix digits.
  Do not change engine-given ordering.

**Mantine.** Provide the locale to Mantine date and other components that
carry their own strings (check which we use), and keep layouts tolerant of
text 30-40% longer than English at 375 px.

**Loading.** Ship the active language only: the base catalogue is bundled
and others lazy-load per language (and per area where it pays), so the
bundle debt in `tech-debt.md` does not grow for every language.

**Language switcher.** A control in the app shell (and signed-out screens)
showing each language by its own name (Deutsch, not German), never flags.
Set `<html lang>`, and `dir` when RTL arrives.

**Accessibility.** `aria-label`s, titles, `alt` text, document title and
validation messages are translated too, not only visible text.

**Guard rails (CI).**
- ESLint rule against literal JSX text and user-facing string attributes
  (`i18next/no-literal-string` or equivalent), with an allow-list for code.
- Key extraction check: fail on missing keys in any shipped language, unused
  keys, and placeholder mismatches between languages.
- Test helper that renders with a pseudo-locale (accented, lengthened) to
  surface hard-coded text and layout overflow.
- Unit tests for the `ApiError.code` -> message lookup and the fallback to
  engine `detail`.

## Proposed work items

- **WI-1** LADR recording the decisions above (library, engine-text stance,
  preference storage, RTL position). Cross-check against `docs/architecture.md`
  and LADR-0001.
- **WI-2** Plumbing: provider, typed catalogue, locale detection and
  persistence, `<html lang>`, locale-aware `Intl` helpers, test utilities.
- **WI-3** Language switcher in the shell.
- **WI-4** Extract strings area by area (one commit per area; shell and
  sign-in first), with the lint rule on from the start for extracted areas.
- **WI-5** Error-code message catalogue for `ApiError.code`.
- **WI-6** Second language catalogue, reviewed by a fluent person; pseudo-locale
  and 375 px overflow check.
- **WI-7** CI checks; README note on adding a language; reconcile
  `tech-debt.md` and `deferred-decisions.md` (RTL, engine-text translation,
  server-side preference).

## Out of scope

- Translating engine-supplied text (class labels, `detail`): phase 2, via
  `ss_localised-class-labels.md`.
- Right-to-left layout, unless the owner pulls it in.
- Per-person language stored on the engine.
- Currency or unit conversion (scores and measurements are the engine's).
