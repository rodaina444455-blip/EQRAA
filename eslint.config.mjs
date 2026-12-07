export default [
  {
    files: ['app/**/*.{js,jsx}', '*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: { 'no-unreachable': 'error' },
  },
  {
    files: ['app/**/*.js'],
    rules: { 'no-unused-vars': ['error', { args: 'none', varsIgnorePattern: '^_' }] },
  },
  { ignores: ['.next/**', 'out/**', 'node_modules/**'] },
];
