import { defineConfig } from 'vite';
import { createFrontendConfig } from './frontend/vite.config.js';

// Vercel builds from the repository root (see vercel.json) while the Vite
// project lives in frontend/. Delegating keeps the production VITE_API_URL
// validation and chunking identical for both build entry points.
export default defineConfig((context) => ({
  ...createFrontendConfig(context),
  root: 'frontend',
}));
