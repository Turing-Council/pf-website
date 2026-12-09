import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTs from 'eslint-config-next/typescript'

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/no-empty-object-type': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          vars: 'all',
          args: 'after-used',
          ignoreRestSiblings: false,
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^(_|ignore)',
        },
      ],
    },
  },
  // New react-hooks rules shipped with eslint-config-next 16; the template code (theme providers,
  // Card, Header) violates them. Keep as warnings until that code is reworked.
  {
    files: ['**/*.{js,jsx,mjs,ts,tsx,mts,cts}'],
    rules: {
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
  // Folder rules: the public site and the council dashboard never import from each other.
  // Shared code goes to `src/ui`, `src/lib`, `src/access` or `src/collections`.
  {
    files: ['src/site/**/*.{ts,tsx}', 'src/app/(site)/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/council', '@/council/**', '**/council/**'],
              message: 'site/ must not import from council/. Move shared code to ui/ or lib/.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/council/**/*.{ts,tsx}', 'src/app/(council)/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/site', '@/site/**', '**/site/**'],
              message: 'council/ must not import from site/. Move shared code to ui/ or lib/.',
            },
          ],
        },
      ],
    },
  },
  {
    ignores: ['.next/', 'src/payload-types.ts', 'src/payload-generated-schema.ts'],
  },
]

export default eslintConfig
