import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveApiBaseUrl, resolveSocketUrl } from './src/services/apiUrl.js';

const frontendDirectory = dirname(fileURLToPath(import.meta.url));

export const createFrontendConfig = ({ mode }) => {
  const env = loadEnv(mode, frontendDirectory, 'VITE_');
  if (mode === 'production') {
    const apiUrl = resolveApiBaseUrl(env.VITE_API_URL, { production: true });
    resolveSocketUrl(env.VITE_SOCKET_URL, apiUrl, { production: true });
  }

  return {
    plugins: [react()],
    server: {
      port: 5173,
      open: true,
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules\/(react|react-dom|react-router-dom)\//,
              },
              {
                name: 'vendor-ui',
                test: /node_modules\/(lucide-react|axios|zustand)\//,
              },
              {
                name: 'vendor-realtime',
                test: /node_modules\/socket\.io-client\//,
              },
              {
                name: 'vendor-analytics',
                test: /node_modules\/@vercel\/analytics\//,
              },
            ],
          },
        },
      },
    },
  };
};

export default defineConfig(createFrontendConfig);
