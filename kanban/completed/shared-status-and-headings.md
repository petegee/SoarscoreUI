# Story — One way to show status, headings and names

**Status:** Complete, built 2026-12-29 · **Raised:** 2026-12-28 (design review)

## What

- **A shared status badge** that maps each engine state to one colour and
  word. A drawn task-round is orange on My draw and blue on Run the day.
- **"Not recorded" in a quieter style.** It is the normal state at the start
  of the day, and reads as a fault in solid red.
- **A shared page header and section title**, so one heading level looks the
  same everywhere and the screen's own title leads over the competition name.
- **One word for one thing:** "Score" and "Enter", "Results" and "Standings".
- **Spacing from the theme scale**, not a mix of named and pixel gaps.

## Why it matters

Serves **C6, D1, R1**: a state or a place reads the same wherever it is met.
`src/theme.ts` sets contrast only, so each screen chooses for itself.

## Before starting

- Keep the contrast work in `src/theme.ts`; check both colour schemes.
- "Score" (others) and "Enter" (own) may be a deliberate difference. Settle
  the words with the owner.

## Plan

- **WI-1 Status badge.** `src/common/StatusBadge.tsx` holds one word and
  colour per state. Drawn and In progress blue, Complete gray, Annulled red,
  Provisional orange, Recorded green. "Not recorded" is a plain bordered
  badge.
- **WI-2 Headings.** `src/shell/headings.tsx`: `PageTitle`, `SectionTitle`
  and `PageHeader`. The competition name stays the level 1 heading but is
  styled below the screen's title, which is the same size on every screen.
  Panels that were level 2 beside their page's title are now level 3.
- **WI-3 One word for one thing.** The owner settled the words
  (2026-12-28). The action is "Enter": the "Score" menu item, card button and
  page titles read "Enter scores", and "Score another pilot" reads "Enter
  another pilot's scores". "Results" names the area: the phone tab and the
  back links say it. "Standings" names only the ranked table, and "Score" only
  the number. A card with **Enter** (the person's own entries) drops **Enter
  scores**: other pilots' scores are a link on the page Enter opens.
- **WI-4 Spacing.** Every gap, margin and padding names a theme step;
  `src/theme.ts` adds `3xs` (2 px) and `2xs` (6 px).

**End-to-end:** none new, because the change is presentation and Vitest covers
it; `npm run e2e` run because the journeys drive these screens.

**Not covered:** `App.tsx` and `DevSession.tsx` (before the theme's screens),
the printed score cards and the pre-React error page keep their own sizes. An
own entry's screen still has no large title: its round is one dimmed line
(`score-form-save-reach.md` WI-2).

## Verification (2026-12-29)

- Lint, format check, build, `npm test` (1066) and `npm run e2e` (87 passed,
  23 skipped).
- Viewports: 19 screens at 375 px and 1280 px, each light and dark, against
  the e2e engine. None scrolls the page sideways. The score entry form is as
  the e2e journeys drive it, at 375 px.
- Not looked at: a pilot's results, a person, a pilot group, the dummy entry,
  score cards, sign-in, not-found, and any screen on a real phone.
- `ui-reviewer`: no P0 or P1. Its findings are fixed, except the area's name
  in `docs/`, recorded in `tech-debt.md`.
