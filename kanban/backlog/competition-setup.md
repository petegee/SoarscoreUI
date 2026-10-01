# Story — Competition setup (Organise)

**Status:** Backlog · **Raised:** 2026-10-02 (LADR-0001)

## What

The organiser's setup screens:

- **Create competition.** A class picker groups `/class-definitions` versions
  by name and designation, latest `publishedAt` first.
- **People and competitors.** Search `/people` (always with a criterion),
  `/register-person`, `/register-competitor`, `/withdraw-competitor`.
- **Parameters** (`/bind-parameter`) and **instruments**
  (`/declare-instruments`), driven by the class definition.
- **Capture policy** (`/configure-capture-policy`). Default to
  `AnyRegisteredPerson` for own-device scorers, but let the organiser choose.
- **Teams and protection groups** (optional for v1).

## Why it matters

Nothing can be drawn, captured or scored until a competition exists with its
field and configuration. An unset capture policy means only organisers can
enter scores.

## Before starting

- **Depends on** `generated-api-client.md` and `sign-in-and-identity.md`.
- Read integrators guide §5, Phase A, for the order and the freeze rules:
  - registration closes at draw acceptance (`competition.field.frozen`);
  - competition-setup parameters freeze then too;
  - protection-group edits are refused while a live draw exists.
- Parameters and instruments come from the class definition only (law 4).
