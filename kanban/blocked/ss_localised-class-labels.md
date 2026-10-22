# Story — Engine: localised class labels (ss_)

**Status:** Blocked (awaiting SoarScore2) · **Raised:** 2026-10-22 · **Waiting
on the engine owner.** Phase 2 of `kanban/backlog/internationalisation.md`;
the UI does not wait on it for phase 1.

## Hand-over to SoarScore2

### What

Let a client ask for human-readable names in a chosen language, so a UI that
is translated can show class vocabulary (metric, flight, penalty, parameter
and phase names) and error text in the same language.

### Verified facts

- Checked 2026-10-22, read-only: SoarScore2 `docs/`, its integrators guide,
  NFRs and LADR-0002/0003 contain no localisation, language or culture concept
  for API responses. Class definitions and problem `detail` are English only.
  (Commit not recorded: the UI session may not run git in that tree, law 1.
  SoarScore2 should confirm against its head.)
- The UI branches on stable `ApiError.code` and takes all class vocabulary
  from `GET /class-definition` (laws 4 and 7), so it has no place to add
  translations without breaking those laws.

### Why it matters to the UI

SoarscoreUI is being made multi-language. Without this, a translated screen
shows English metric, penalty and parameter names, and English `detail`
text, inside otherwise translated text. Scorers on phones read these names
constantly.

### Proposed shape (SoarScore2 to settle)

- Honour `Accept-Language` on `GET /class-definition` (and problem
  `detail`), falling back to English; or return labels as a
  `{ "en": "...", "de": "..." }` map per label.
- Translations live with the class definition, versioned with it, so a
  published class version stays reproducible (check LADR-0002).
- Stable ids and codes never change with language.

### Design questions

- Who authors and reviews class translations, and where does the
  authoritative text for rule terms come from?
- Does a missing translation fall back per label or per class version?
- Does the choice affect caching or ETags of class definitions?
- Is `detail` worth localising, or only labels (the UI already maps
  `ApiError.code` to its own message)?

### Acceptance

- A client can retrieve a class definition with labels in a requested
  language, falling back to English per label, without any change to ids,
  codes or scoring.
- Existing clients that send no language see unchanged output.
- The OpenAPI document shows the new parameter or shape, so
  `npm run api:generate` picks it up.
