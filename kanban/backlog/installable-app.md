# Story — Installable app (PWA manifest)

**Status:** Backlog · **Raised:** 2026-10-03 (noticed while starting
`app-shell-and-navigation.md`; LADR-0001 "Installability")

## What

Let scorers add SoarscoreUI to their phone's home screen and open it
full-screen:
- a web app manifest: name, short name, start URL, `display: standalone`,
  theme and background colours, and icons (192 px, 512 px, maskable);
- `theme-color` and Apple touch-icon tags in `index.html`.

There is no service worker and no offline queue (`kanban/deferred-decisions.md`).

## Why it matters

Scorers use their own phones all day. A home-screen app is one tap away and
hides the browser chrome, so there is more room for the form.

## Before starting

- LADR-0001: "A PWA manifest (home-screen install); no offline service-worker
  queue."
- Check what iOS Safari and Android Chrome each need for install, and that
  the icons survive Android's maskable crop.
