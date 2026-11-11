import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { globalIgnores } from 'eslint/config'

// Test code (and the src/test/ support it shares) is exempt from the law rules
// below: fixtures name classes, metrics and storage freely.
const TESTS = ['src/**/*.test.{ts,tsx}', 'src/test/**']

// A selector rule like no-restricted-syntax, under its own name, so a law's
// rule can share files with law 3's no-restricted-syntax and be switched off on
// one line by name.
const selectorRule = (description) => ({
  meta: {
    type: 'problem',
    docs: { description },
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: { selector: { type: 'string' }, message: { type: 'string' } },
        required: ['selector', 'message'],
        additionalProperties: false,
      },
    },
  },
  create(context) {
    const handlers = {}
    for (const { selector, message } of context.options) {
      const previous = handlers[selector]
      handlers[selector] = (node) => {
        previous?.(node)
        context.report({ node, message })
      }
    }
    return handlers
  },
})

const laws = {
  rules: {
    'no-class-specific-logic': selectorRule(
      'CLAUDE.md law 4: nothing branches on a competition class or on a name the class declares.',
    ),
  },
}

// Law 4 (CLAUDE.md): no class-specific logic. Everything that varies by class
// comes from GET /class-definition; the UI never branches on a class code or
// name, or on the name of a metric, parameter, task, flight or penalty that a
// class declares.
const COMPARISON = String.raw`/^[!=]==?$/`
const CLASS_CODE = String.raw`/^(F[1-9][A-Z]|ALES)\b/i` // F3K, F5J, F3B, F5B, ALES 200, ...
const CLASS_FIELDS = String.raw`/^(className|classCode|classDefinitionName|faiDesignation)$/`
const DECLARED_FIELDS = String.raw`/^(metric|metricRef|metricName|parameterName|paramName|parameterRef|infractionType|taskRef|taskCode|lookupRef|lookupName)$/`
const DECLARED_NAME_OWNERS = String.raw`/^[mpt]$|metric|param|flight|task|penalt|lookup|definition/i`
const NON_EMPTY_STRING = String.raw`/./`

// A field compared with a non-empty string literal, written on either side,
// plainly (x.f) or through optional chaining (x?.f), or as a bare variable.
function comparedWithLiteral({ fields, nameOwners }) {
  const selectors = []
  for (const [side, other] of [
    ['left', 'right'],
    ['right', 'left'],
  ]) {
    const literal = `[${other}.type='Literal'][${other}.value=${NON_EMPTY_STRING}]`
    for (const access of [`${side}.`, `${side}.expression.`]) {
      if (fields) selectors.push(`BinaryExpression[operator=${COMPARISON}][${access}property.name=${fields}]${literal}`)
      if (nameOwners) {
        selectors.push(
          `BinaryExpression[operator=${COMPARISON}][${access}property.name='name'][${access}object.name=${nameOwners}]${literal}`,
        )
      }
    }
    if (fields) selectors.push(`BinaryExpression[operator=${COMPARISON}][${side}.name=${fields}]${literal}`)
  }
  return selectors.join(', ')
}

const LAW_4 = [
  {
    selector: [
      `BinaryExpression[operator=${COMPARISON}] > Literal[value=${CLASS_CODE}]`,
      `SwitchCase[test.value=${CLASS_CODE}]`,
      `CallExpression[callee.property.name=/^(includes|startsWith|endsWith|indexOf|lastIndexOf|has|get)$/] > Literal[value=${CLASS_CODE}]`,
      `ArrayExpression > Literal[value=${CLASS_CODE}]`,
      `Property[key.name=${CLASS_CODE}]`,
      `Property[key.value=${CLASS_CODE}]`,
    ].join(', '),
    message:
      'No class-specific logic (law 4): this compares with a competition-class code. What varies by class comes from GET /class-definition.',
  },
  {
    selector: [
      comparedWithLiteral({ fields: CLASS_FIELDS }),
      `SwitchStatement[discriminant.property.name=${CLASS_FIELDS}] > SwitchCase[test.type='Literal']`,
    ].join(', '),
    message:
      'No class-specific logic (law 4): this branches on which competition class it is. What varies by class comes from GET /class-definition.',
  },
  {
    selector: [
      comparedWithLiteral({ fields: DECLARED_FIELDS, nameOwners: DECLARED_NAME_OWNERS }),
      `SwitchStatement[discriminant.property.name=${DECLARED_FIELDS}] > SwitchCase[test.type='Literal']`,
      `SwitchStatement[discriminant.property.name='name'][discriminant.object.name=${DECLARED_NAME_OWNERS}] > SwitchCase[test.type='Literal']`,
    ].join(', '),
    message:
      'No class-specific logic (law 4): this compares with a metric, parameter, task, flight or penalty name that a class declares. Read what it means from GET /class-definition.',
  },
]

// Code conventions (CLAUDE.md): the engine is reached only through useEngine()
// (src/api/client.ts), the one place that calls fetch (law 2: the SoarScore2
// API is the only server). Server state lives in TanStack Query, and the
// browser keeps only unsaved drafts and sign-in bookkeeping (law 7: no client
// copy of server state).
const STORAGE_FILES = [
  'src/drafts/store.ts',
  'src/auth/resume.ts',
  'src/auth/DevSession.tsx',
  'src/shell/preferences.ts',
]
const WINDOWS = ['window', 'globalThis', 'self']
const FETCH_MESSAGE =
  'Call the engine through useEngine() (src/api/client.ts), never fetch directly (CLAUDE.md code conventions; law 2: the SoarScore2 API is the only server).'
const STORAGE_MESSAGE =
  'No client copy of server state (law 7): server state lives in TanStack Query. Browser storage is only for unsaved drafts (src/drafts/store.ts), sign-in bookkeeping (src/auth/) and device display preferences (src/shell/preferences.ts).'
const OPENAPI_FETCH = { name: 'openapi-fetch', message: FETCH_MESSAGE }
// The app's areas, each a folder under src/ (CLAUDE.md "Users").
const AREAS = ['organise', 'results', 'score']
const ban = (names, message) => ({
  globals: names.map((name) => ({ name, message })),
  properties: WINDOWS.flatMap((object) => names.map((property) => ({ object, property, message }))),
})
const FETCH = ban(['fetch', 'XMLHttpRequest'], FETCH_MESSAGE)
const STORAGE = ban(['localStorage', 'sessionStorage', 'indexedDB'], STORAGE_MESSAGE)
const banIn = (files, ignores, ...bans) => ({
  files,
  ignores,
  rules: {
    'no-restricted-globals': ['error', ...bans.flatMap((b) => b.globals)],
    'no-restricted-properties': ['error', ...bans.flatMap((b) => b.properties)],
  },
})

export default tseslint.config([
  // The generated schema (npm run api:generate) isn't ours to lint.
  globalIgnores(['dist', 'coverage', 'src/api/schema.d.ts']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
      // Type-aware rules (engineering-rigour.md WI-5): each file is linted
      // with its own tsconfig project (src/ by tsconfig.app.json,
      // vite.config.ts by tsconfig.node.json).
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // TanStack Router's createLink returns a component (src/shell/links.tsx).
      'react-refresh/only-export-components': ['error', { extraHOCs: ['createLink'] }],
      // A style rule, left off (engineering-rigour.md WI-5).
      '@typescript-eslint/restrict-template-expressions': 'off',
      // TanStack Router redirects by throwing redirect() (src/router.tsx).
      '@typescript-eslint/only-throw-error': [
        'error',
        { allow: [{ from: 'package', package: '@tanstack/router-core', name: 'Redirect' }] },
      ],
    },
  },
  {
    // Tests hand methods to expectTypeOf() and save window methods to
    // restore them; none is called unbound.
    files: TESTS,
    rules: { '@typescript-eslint/unbound-method': 'off' },
  },
  {
    // The stricter type-aware checks, outside tests (engineering-rigour.md
    // WI-5). Tests may assert non-null: a wrong guess fails the test.
    files: ['**/*.{ts,tsx}'],
    ignores: TESTS,
    rules: {
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-deprecated': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
  {
    // Law 3: Results renders the engine's scores and never computes one, so its
    // code does no arithmetic at all (results-and-standings.md
    // WI-11). Scores are shown through src/shell/formatScore.ts. The same holds
    // for the Score area's engine result (EntryResult.tsx). Capture's own
    // parsing of what a scorer types (src/score/typed.ts) isn't score
    // arithmetic and stays outside the rule.
    //
    // The rendering and wording Results shares with Organise (the standings,
    // the group results and their text) moved to src/common/ in
    // director-shell-run-the-day.md WI-10; they are listed here so the rule
    // still covers them.
    files: [
      'src/results/**/*.{ts,tsx}',
      'src/score/EntryResult.tsx',
      'src/common/standings.ts',
      'src/common/Standings.tsx',
      'src/common/GroupResults.tsx',
      'src/common/groupResults.ts',
      'src/common/refusals.ts',
      'src/common/RefusalNotice.tsx',
      'src/common/resultsText.ts',
    ],
    ignores: TESTS,
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['+', '-', '*', '/', '%', '**'].map((operator) => ({
          selector: `BinaryExpression[operator='${operator}']`,
          message: `No arithmetic where engine scores are shown (law 3): '${operator}'. Show the engine's values; use a template literal for text.`,
        })),
        ...['+=', '-=', '*=', '/=', '%=', '**='].map((operator) => ({
          selector: `AssignmentExpression[operator='${operator}']`,
          message: `No arithmetic where engine scores are shown (law 3): '${operator}'.`,
        })),
        {
          selector: "UnaryExpression[operator='-'][argument.type!='Literal'], UnaryExpression[operator='+']",
          message: 'No arithmetic where engine scores are shown (law 3): a sign change or numeric conversion.',
        },
        { selector: 'UpdateExpression', message: 'No arithmetic where engine scores are shown (law 3): ++ or --.' },
        {
          selector: "CallExpression[callee.object.name='Math']",
          message: 'No arithmetic where engine scores are shown (law 3): Math.',
        },
        {
          selector: 'CallExpression[callee.property.name=/^(reduce|reduceRight|toFixed|toPrecision)$/]',
          message:
            'No arithmetic where engine scores are shown (law 3): totals and rounding are the engine’s; display goes through formatScore.',
        },
      ],
    },
  },
  {
    // Law 4: no class-specific logic (above).
    files: ['src/**/*.{ts,tsx}'],
    ignores: [...TESTS, 'src/api/schema.d.ts'],
    plugins: { laws },
    rules: { 'laws/no-class-specific-logic': ['error', ...LAW_4] },
  },
  // Code conventions: openapi-fetch is src/api's business alone. And the
  // areas keep to themselves: Organise, Score and Results never import each
  // other's modules. What two areas share lives in src/common/ (engine reads
  // and their keys in src/common/queries.ts). No-restricted-imports takes one
  // option set per file, so each area's block repeats the openapi-fetch ban.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [...TESTS, 'src/api/**', ...AREAS.map((area) => `src/${area}/**`)],
    rules: { 'no-restricted-imports': ['error', { paths: [OPENAPI_FETCH] }] },
  },
  ...AREAS.map((area) => ({
    files: [`src/${area}/**/*.{ts,tsx}`],
    ignores: TESTS,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [OPENAPI_FETCH],
          patterns: [
            {
              regex: String.raw`^(\.\./)+(${AREAS.filter((other) => other !== area).join('|')})(/|$)`,
              message: `src/${area}/ doesn't import another area's modules. Move what areas share to src/common/ (engineering-rigour.md WI-3).`,
            },
          ],
        },
      ],
    },
  })),
  // Code conventions and law 7: direct fetch only in src/api, browser storage
  // only in the files that keep drafts and sign-in state. One block per file
  // set, so each file sees exactly the bans that apply to it.
  banIn(['src/**/*.{ts,tsx}'], [...TESTS, 'src/api/**', ...STORAGE_FILES], FETCH, STORAGE),
  banIn(['src/api/**/*.{ts,tsx}'], TESTS, STORAGE),
  banIn(STORAGE_FILES, [], FETCH),
  {
    // The Claude Code hooks (.claude/hooks): plain Node scripts.
    files: ['.claude/hooks/**/*.mjs'],
    extends: [js.configs.recommended],
    languageOptions: { ecmaVersion: 2024, globals: globals.node },
  },
])
