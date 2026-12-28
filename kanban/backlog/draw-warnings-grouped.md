# Story — Make repeated draw warnings readable

**Status:** Backlog · **Raised:** 2026-12-28 (design review)

## What

Warnings of the same kind are shown together instead of as near-identical
paragraphs, on the draw review and in the accept step.

## Why it matters

Serves **O6**: the organiser reviews the draw before accepting it. A
three-round draw with small groups showed five long warnings in a narrow
column, three of them differing only in the round number.

## Before starting

- Group by the engine's warning code. Never parse or rewrite its message, and
  keep every message reachable.
- If a short summary needs the values behind a warning, that is an engine
  change (an `ss_` story).
