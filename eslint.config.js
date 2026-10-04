import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { globalIgnores } from 'eslint/config'

export default tseslint.config([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    rules: {
      // TanStack Router's createLink returns a component (src/shell/links.tsx).
      'react-refresh/only-export-components': ['error', { extraHOCs: ['createLink'] }],
    },
  },
  {
    // Law 3: Results renders the engine's scores and never computes one, so its
    // code does no arithmetic at all (kanban/in-progress/results-and-standings.md
    // WI-11). Scores are shown through src/shell/formatScore.ts.
    files: ['src/results/**/*.{ts,tsx}'],
    ignores: ['src/results/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['+', '-', '*', '/', '%', '**'].map((operator) => ({
          selector: `BinaryExpression[operator='${operator}']`,
          message: `No arithmetic in Results (law 3): '${operator}'. Show the engine's values; use a template literal for text.`,
        })),
        ...['+=', '-=', '*=', '/=', '%=', '**='].map((operator) => ({
          selector: `AssignmentExpression[operator='${operator}']`,
          message: `No arithmetic in Results (law 3): '${operator}'.`,
        })),
        {
          selector: "UnaryExpression[operator='-'][argument.type!='Literal'], UnaryExpression[operator='+']",
          message: 'No arithmetic in Results (law 3): a sign change or numeric conversion.',
        },
        { selector: 'UpdateExpression', message: 'No arithmetic in Results (law 3): ++ or --.' },
        {
          selector: "CallExpression[callee.object.name='Math']",
          message: 'No arithmetic in Results (law 3): Math.',
        },
        {
          selector: "CallExpression[callee.property.name=/^(reduce|reduceRight|toFixed|toPrecision)$/]",
          message: 'No arithmetic in Results (law 3): totals and rounding are the engine’s; display goes through formatScore.',
        },
      ],
    },
  },
])
