import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTION_API_URL, resolveApiBaseUrl, resolveSocketUrl } from '../src/services/apiUrl.js';

test('requires a valid HTTPS API base URL in production', () => {
  assert.equal(
    resolveApiBaseUrl(`${PRODUCTION_API_URL}/`, { production: true }),
    PRODUCTION_API_URL
  );
  assert.throws(() => resolveApiBaseUrl('', { production: true }), /VITE_API_URL is required/);
  assert.throws(() => resolveApiBaseUrl('http://localhost:5000/api', { production: true }), /HTTPS/);
  assert.throws(() => resolveApiBaseUrl('https://localhost:5000/api', { production: true }), /localhost/);
  assert.throws(() => resolveApiBaseUrl('https://api.example.com/api', { production: true }), /must be https:/);
  assert.throws(() => resolveApiBaseUrl('https://api.example.com', { production: true }), /end in \/api/);
});

test('uses a supplied localhost fallback only outside production', () => {
  assert.equal(
    resolveApiBaseUrl(undefined, {
      production: false,
      developmentFallback: 'http://localhost:5000/api',
    }),
    'http://localhost:5000/api'
  );
  assert.throws(() => resolveApiBaseUrl(undefined, { production: false }), /VITE_API_URL is required/);
});

test('derives realtime URL from the API URL and rejects localhost in production', () => {
  assert.equal(
    resolveSocketUrl(undefined, PRODUCTION_API_URL, { production: true }),
    'https://one-call-service-4.onrender.com'
  );
  assert.throws(
    () => resolveSocketUrl('http://localhost:5000', PRODUCTION_API_URL, { production: true }),
    /HTTPS/
  );
  assert.throws(
    () => resolveSocketUrl('https://other.example.com', PRODUCTION_API_URL, { production: true }),
    /production API origin/
  );
});
