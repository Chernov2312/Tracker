import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const workspaceSrc = '{apps/api,apps/web,packages/shared}/src';

export default defineConfig({
  resolve: {
    alias: {
      '@tracker/shared': fileURLToPath(new URL('./packages/shared/src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: [`${workspaceSrc}/**/*.{test,spec}.{ts,tsx}`],
    coverage: {
      provider: 'v8',
      include: [`${workspaceSrc}/**/*.{ts,tsx}`],
      exclude: ['**/*.{test,spec}.{ts,tsx}', '**/*.d.ts'],
      reporter: ['text'],
      thresholds: { lines: 80 },
    },
  },
});
