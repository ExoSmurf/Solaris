import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default [
    { ignores: ['.notes/', 'dist/', 'node_modules/', 'test-results/', 'playwright-report/', 'public/'] },
    js.configs.recommended,
    ...tseslint.configs.recommended.map((config) => ({ ...config, files: ['**/*.{ts,tsx}'] })),
    { ...reactHooks.configs.flat.recommended, files: ['src/**/*.{ts,tsx}'] },
    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: { ...globals.browser },
        },
        rules: {
            eqeqeq: ['error', 'always'],
            'prefer-const': 'error',
            'no-var': 'error',
            quotes: ['error', 'single', { avoidEscape: true }],
            semi: ['error', 'always'],
        },
    },
    {
        files: ['**/*.js'],
        rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
    },
    {
        files: ['tests/**', '*.config.js'],
        languageOptions: { globals: { ...globals.node, ...globals.browser } },
    },
];
