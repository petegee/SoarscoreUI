# Story — One way to show status, headings and names

**Status:** Backlog · **Raised:** 2026-12-28 (design review)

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
