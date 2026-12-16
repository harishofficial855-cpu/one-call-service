import { resolveApiBaseUrl, resolveSocketUrl } from './apiUrl.js';

const isProduction = import.meta.env.PROD;
const developmentFallback = import.meta.env.DEV
  ? 'http://localhost:5000/api'
  : undefined;

export const API_URL = resolveApiBaseUrl(import.meta.env.VITE_API_URL, {
  production: isProduction,
  developmentFallback,
});

export const SOCKET_URL = resolveSocketUrl(
  import.meta.env.VITE_SOCKET_URL,
  API_URL,
  { production: isProduction }
);
