import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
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
});
