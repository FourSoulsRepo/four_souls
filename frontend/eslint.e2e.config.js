// ESLint for the UI tests in e2e/ (37.11): a small set, for what makes a
// test pass or fail for no reason. It sits here because ESLint and its
// plugins are frontend packages; e2e/package.json's lint script names it.
import { join } from 'node:path';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const conditionalSkip = 'A test that does not suit its deal must fail: fix the deal, or ban a card with a reason (CLAUDE.md 5.16).';

export default defineConfig(
  { ignores: ['node_modules/', 'test-results/'] },
  {
    files: ['**/*.ts'],
    plugins: { '@typescript-eslint': tseslint.plugin },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        project: ['./tsconfig.json'],
        tsconfigRootDir: join(import.meta.dirname, '..', 'e2e'),
      },
    },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      // A check nobody waits for passes whatever it finds.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='test'][callee.property.name=/^(only|fixme)$/]",
          message: 'Runs one test only, or none: never in a commit.',
        },
        {
          // Asking the page, so inside the test: the deal decides. A skip
          // by project, language or build asks nothing.
          selector: "CallExpression[callee.object.name='test'][callee.property.name='skip'] AwaitExpression",
          message: conditionalSkip,
        },
        {
          selector: "CallExpression[callee.object.name='test'][callee.property.name='skip'] > Literal.arguments[value=true]",
          message: conditionalSkip,
        },
        {
          selector: "TSPropertySignature[key.name='fourSouls'] > TSTypeAnnotation > TSTypeLiteral",
          message: 'window.fourSouls has its type in app.ts; never write the store by hand (FR-94).',
        },
      ],
    },
  },
);
