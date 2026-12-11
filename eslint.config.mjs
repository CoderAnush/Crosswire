// ESLint flat config (ESLint 9 and later read this file, not .eslintrc).
// TypeScript files need the typescript-eslint parser, which the old config lacked,
// so lint could not read any .ts file before this change.
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  // Never lint installed packages or build output.
  { ignores: ['node_modules/**', 'dist/**'] },

  // Recommended TypeScript rules for every source and test file.
  ...tseslint.configs.recommended,

  {
    files: ['src/**/*.{ts,tsx}', 'test/**/*.ts'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      // Hooks must be called in the same order on every render.
      'react-hooks/rules-of-hooks': 'error',
    },
  },
);
