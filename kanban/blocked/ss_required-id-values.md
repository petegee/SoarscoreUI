# SS Story — Id `value` marked required in the OpenAPI document

**Status:** Blocked (awaiting SoarScore2) · **Raised:** 2026-10-23
(`engineering-rigour.md` WI-3; the trigger in `kanban/tech-debt.md`, "The
generated ID types have an optional `value`")

## What

Every strongly-typed id the engine sends (`CompetitionId`, `PersonId`,
`CompetitorId`, `EntryId`, `GroupId`, …) arrives as `{"value":"<guid>"}`, and
`value` is always there. But the OpenAPI document doesn't list `value` as
required on those schemas, so the UI's generated types say
`{ value?: string }`, and the UI falls back with `value ?? ''` wherever an id
must be a string. There are now 46 such fallbacks outside tests (at
SoarscoreUI `a066827`), the trigger the tech-debt entry set. This story asks
SoarScore2 to mark id `value` as required in the document.

## Blocking note

- **Nothing in the UI waits on it.** The fallbacks are dead code: the engine
  never omits `value`. The debt is noise, and a fallback that would hide a
  real missing id as `''` if one ever appeared.
- **When it lands**, a small UI change runs `npm run api:generate` (each id
  becomes `{ value: string }`), removes the `value ?? ''` fallbacks and the
  `if (!id) continue` guards `tsc` then shows to be redundant, and ticks the
  tech-debt entry.

## Hand-over to SoarScore2

### What

In the OpenAPI document served at `/openapi/v1.json`, list `value` under
`required` on every strongly-typed id schema. Wire behaviour doesn't change:
the engine already always sends `value`.

### Verified facts

Observed read-only on 2026-10-23 in the SoarScore2 working tree (branch
`master` at `2d09966`):

- Every id is a positional record struct over a non-nullable `Guid`, with no
  `required` keyword and no `[JsonRequired]`:
  - `PersonId`: `src/Soarscore.Domain/People/Person.cs:19`;
  - `CompetitionId`: `src/Soarscore.Domain/Competitions/Competition.cs:27`
    (`public readonly record struct CompetitionId(Guid Value) : IParsable<CompetitionId>`);
  - `CompetitorId` (`:54`) and `GroupId` (`:83`) in the same file;
  - `EntryId`: `src/Soarscore.Domain/Entries/Entry.cs:42`;
  - `ScoringTeamId` (`:23`) and `ProtectionGroupId` (`:49`):
    `src/Soarscore.Domain/Competitions/Teams.cs`;
  - `PilotGroupId`: `src/Soarscore.Domain/PilotGroups/PilotGroup.cs:39`.
  - The convention: `src/Soarscore.Domain/Shared.cs:11-13` and
    `docs/ladr/ladr-0003-library-choices.md:41`.
- No converter handles ids, so System.Text.Json's default gives
  `{"value":"<guid>"}`. `ConfigureHttpJsonOptions`
  (`src/Soarscore.Api/Composition.cs:78-91`) adds only the class-definition
  converters (`ClassDefinitionIngestion.cs:136-138`).
- The document comes from Microsoft.AspNetCore.OpenApi:
  `builder.Services.AddOpenApi(...)` at `src/Soarscore.Api/Composition.cs:52`,
  with one document transformer (`Auth/BearerSecurityScheme.cs:14-33`, the
  bearer scheme only). There is no schema transformer.
- The integrators guide states the shape but not that `value` is always
  present: `src/Soarscore.Api/wwwroot/integrators-guide.html:221-227`.
- Other schemas do come out with required members. `CompetitionRosterEntry`,
  a positional `sealed record` class
  (`src/Soarscore.Application/Queries/Competitions/GetCompetitionRoster.cs:37-41`),
  generates a required `competitorRef`. The id structs' `Value` doesn't.
  - **Likely cause** (not verified): the exporter marks a member required when
    it is `required` or matches a constructor parameter System.Text.Json
    deserializes through. A struct deserializes through its implicit
    parameterless constructor unless its primary constructor carries
    `[JsonConstructor]`, so `Value` isn't required.
- As served (the UI's generated `src/api/schema.d.ts`, from the deployed
  engine): `CompetitionId: { value?: string }`, and likewise for
  `CompetitorId`, `EntryId`, `GroupId`, `PersonId`, `PilotGroupId`,
  `ProtectionGroupId` and `ScoringTeamId`.

### Why it matters to the UI

- **Strict TypeScript.** The UI's types come only from the OpenAPI document
  (SoarscoreUI CLAUDE.md, code conventions); it never hand-writes a wire
  type. An optional `value` forces a fallback at each of 46 places that need
  the id as a string: route params, React keys, map keys, and ids sent back
  in commands.
- **A hidden fault.** If an id ever did arrive without `value`, `?? ''`
  would quietly turn it into an empty id rather than fail where it is read.
- With `value` required, the generated types say what the engine does, and
  the fallbacks go.

### Proposed shape (SoarScore2 to settle)

- Either annotate each id's `Value` (`[property: JsonRequired]`, or a
  `[JsonConstructor]` primary constructor if that is what the exporter
  reads), or add one OpenAPI schema transformer that marks `value` required
  on every id schema, so new ids inherit it.
- Document-only otherwise: no change to the JSON on the wire, and no breaking
  change for clients (NFR-2), since `value` was always sent.
- `[JsonRequired]` would also make the engine refuse an id object without
  `value` in a command body, where today it would bind an empty `Guid`.
  That may be welcome, but it is a behaviour change: say which was chosen.

### Design questions

- Annotation per id type, or a transformer keyed on the `XId(Guid Value)`
  convention? The transformer is one place; the annotation is visible where
  the type is declared.
- Should a command body's id missing `value` be refused (a stable
  `validation.*` code) rather than bound as `Guid.Empty`?
- Is there a test that pins the document (none was found), so a new id can't
  regress it?

### Acceptance

- `/openapi/v1.json` lists `value` under `required` on every id schema
  (`CompetitionId`, `CompetitorId`, `EntryId`, `GroupId`, `PersonId`,
  `PilotGroupId`, `ProtectionGroupId`, `ScoringTeamId`, and any other
  `XId(Guid Value)`).
- Responses are unchanged on the wire.
- The UI's `npm run api:generate` gives `{ value: string }` for each.
