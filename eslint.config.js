import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

/**
 * Architekturregel (MW-01): src/core ist framework-frei und ohne DOM-Zugriff,
 * damit die Logik später in der iPhone-App wiederverwendet werden kann.
 */
export const coreRestrictions = {
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        {
          group: ['react', 'react/*', 'react-dom', 'react-dom/*'],
          message: 'src/core muss framework-frei bleiben (kein React).',
        },
        {
          group: ['**/ui/**', '../ui', '../ui/*'],
          message: 'src/core darf nicht aus src/ui importieren.',
        },
      ],
    },
  ],
  'no-restricted-globals': [
    'error',
    ...[
      'window',
      'document',
      'localStorage',
      'sessionStorage',
      'navigator',
      'indexedDB',
      'location',
    ].map((name) => ({
      name,
      message: `src/core darf keine Browser-API (${name}) verwenden. Bitte als Parameter übergeben.`,
    })),
  ],
};

export default tseslint.config(
  {
    ignores: [
      'dist',
      'coverage',
      'playwright-report',
      'test-results',
      'installer/windows/out',
      'installer/windows/launcher/web',
      'ios',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}', 'src/main.tsx'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['src/core/**/*.ts'],
    rules: coreRestrictions,
  },
);
