import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const rootEnvDir = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootEnvDir, ['PORT', 'API_PROXY_TARGET']);

  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/api': env.API_PROXY_TARGET ?? `http://127.0.0.1:${env.PORT ?? 3001}`,
      },
    },
  };
});
