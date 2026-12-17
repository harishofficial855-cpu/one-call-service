export const PRODUCTION_API_URL = 'https://one-call-service-4.onrender.com/api';

const isLoopbackHost = (hostname) => (
  hostname === 'localhost' ||
  hostname.endsWith('.localhost') ||
  hostname === '127.0.0.1' ||
  hostname === '::1' ||
  hostname === '[::1]'
);

const parseUrl = (value, variableName) => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${variableName} must be configured.`);
  }

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error(`${variableName} must be an absolute URL.`);
  }

  if (url.username || url.password || url.search || url.hash) {
    throw new Error(`${variableName} must not contain credentials, a query, or a fragment.`);
  }

  return url;
};

export const resolveApiBaseUrl = (value, { production = false, developmentFallback } = {}) => {
  if (typeof value !== 'string' || !value.trim()) {
    if (!production && developmentFallback) return developmentFallback;
    throw new Error('VITE_API_URL is required; set it to the deployed API URL ending in /api.');
  }

  const url = parseUrl(value, 'VITE_API_URL');
  const path = url.pathname.replace(/\/+$/, '');
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('VITE_API_URL must use HTTP or HTTPS.');
  }
  if (!path.endsWith('/api')) {
    throw new Error('VITE_API_URL must end in /api.');
  }
  if (production && url.protocol !== 'https:') {
    throw new Error('VITE_API_URL must use HTTPS in production.');
  }
  if (production && isLoopbackHost(url.hostname)) {
    throw new Error('VITE_API_URL must not point to localhost in production.');
  }

  const apiBaseUrl = `${url.origin}${path}`;
  if (production && apiBaseUrl !== PRODUCTION_API_URL) {
    throw new Error(`VITE_API_URL must be ${PRODUCTION_API_URL} in production.`);
  }

  return apiBaseUrl;
};

export const resolveSocketUrl = (value, apiBaseUrl, { production = false } = {}) => {
  const configuredUrl = typeof value === 'string' ? value.trim() : '';
  const socketUrl = configuredUrl || apiBaseUrl.replace(/\/api\/?$/, '');
  const url = parseUrl(socketUrl, 'VITE_SOCKET_URL');

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('VITE_SOCKET_URL must use HTTP or HTTPS.');
  }
  if (production && url.protocol !== 'https:') {
    throw new Error('VITE_SOCKET_URL must use HTTPS in production.');
  }
  if (production && isLoopbackHost(url.hostname)) {
    throw new Error('VITE_SOCKET_URL must not point to localhost in production.');
  }

  if (production && url.origin !== new URL(apiBaseUrl).origin) {
    throw new Error('VITE_SOCKET_URL must use the production API origin.');
  }

  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
};
