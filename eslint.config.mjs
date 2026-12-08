import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/dist/', '**/build/', '**/coverage/']),
  {
    files: ['{apps/api,apps/web,packages/shared}/**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommended],
  },
);
