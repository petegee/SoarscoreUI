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

## Before starting

Settle these with the owner (`CLAUDE.md`: cross-check before landing, and ask
before adding to `docs/`). They shape the whole plan.

- **Engine text is out of our hands.** SoarScore2 has no localisation
  (checked 2026-10-22: no language, culture or i18n concept in its API,
  guide, NFRs or LADRs). Two things we display arrive in English only:
  - class-definition labels (metric, flight, penalty and parameter names,
    from `GET /class-definition`) and any other engine-owned names;
  - `ApiError.detail` and defect messages.
  Law 4 forbids hard-coding class vocabulary in the client, so we **cannot**
  translate those ourselves by branching on class code. Proposed stance:
  translate only text we own; show engine text as received; **branch on
  `ApiError.code`** (a stable code, per `CLAUDE.md`) and look up our own
  message for it, falling back to the engine's `detail`. If owners want
  class-label translation, that is an `ss_` hand-over to SoarScore2 (law 1),
  not a client table. Do not decide this by building a table.
- **Which languages first?** Needs an owner answer: the real second language,
  and who translates and reviews it (scoring terms such as "reflight" and
  "task-round" need domain-aware translators).
- **Right-to-left?** Assume out of scope for v1; record it in
  `deferred-decisions.md` unless the owner wants it. Prefer logical CSS
  properties in any new styling so it stays possible.
- **Where the preference lives.** Proposed: browser `localStorage`, defaulting
  from `navigator.languages`. Per-person server-side storage would need an
  engine change; defer (law 7 only forbids caching server state, and a
  display preference is not server state).

## Approach (best practice, to be refined into work items)

**Library.** Use `i18next` with `react-i18next` (mature, typed keys, plurals
via `Intl.PluralRules`, lazy-loaded namespaces). The alternative is
`react-intl` / FormatJS, which is stricter about ICU message syntax. Pick
with a short evaluation recorded in a LADR (`docs/ladr/`, owner approval
first). Check current docs with context7 before choosing versions.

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

- **WI-1** Decisions and LADR: library, languages, engine-text stance,
  preference storage, RTL position. Cross-check against `docs/architecture.md`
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

- Translating engine-supplied text (class labels, `detail`): an `ss_`
  hand-over if wanted.
- Right-to-left layout, unless the owner pulls it in.
- Per-person language stored on the engine.
- Currency or unit conversion (scores and measurements are the engine's).
