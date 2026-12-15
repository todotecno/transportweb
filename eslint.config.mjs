import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

// eslint-config-next v16 exporta configs flat nativas: se importan directamente
// (el bridge legacy @eslint/eslintrc no puede validarlas y crashea con
// "Converting circular structure to JSON").
const eslintConfig = [
  {
    ignores: ['coverage/**'],
  },
  // Configuraciones compartidas de Next (core-web-vitals + TS)
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      'react/no-unescaped-entities': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },
  // Desactiva reglas de ESLint que pelean con Prettier (siempre al final)
  prettier,
];

export default eslintConfig;
