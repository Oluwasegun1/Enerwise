import baseConfig from '@enerwise/config/eslint/base';

export default [
  {
    ignores: ['.next/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**', 'drizzle/**'],
  },
  ...baseConfig,
];
