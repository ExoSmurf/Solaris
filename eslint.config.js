import js from '@eslint/js';
import globals from 'globals';

export default [
    { ignores: ['.notes/', 'dist/', 'node_modules/', 'test-results/', 'playwright-report/', 'public/', 'main.js'] },
    js.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: { ...globals.browser },
        },
        rules: {
            eqeqeq: ['error', 'always'],
            'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
            'prefer-const': 'error',
            'no-var': 'error',
            quotes: ['error', 'single', { avoidEscape: true }],
            semi: ['error', 'always'],
        },
    },
    {
        files: ['tests/**', '*.config.js'],
        languageOptions: { globals: { ...globals.node, ...globals.browser } },
    },
];
