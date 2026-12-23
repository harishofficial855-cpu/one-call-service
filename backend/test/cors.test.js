import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createCorsMiddleware } from '../middleware/cors.js';

const requestPreflight = async (origin, options = {}, requestedMethod = 'GET') => {
  const app = express();
  app.use(createCorsMiddleware(options));
  app.get('/health', (req, res) => res.status(200).json({ success: true }));
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    return await fetch(`http://127.0.0.1:${address.port}/health`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': requestedMethod,
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

const requestApi = async (origin, path, options = {}) => {
  const app = express();
  app.use(createCorsMiddleware(options));
  app.get('/api/services', (req, res) => res.status(200).json({ success: true, count: 16 }));
  app.get('/api/providers', (req, res) => res.status(200).json({ success: true, count: 25 }));
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    return await fetch(`http://127.0.0.1:${address.port}${path}`, {
      headers: { Origin: origin },
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

test('allows the configured production frontend origin with credentialed API headers', async () => {
  const origin = 'https://one-call-service-d3r2.vercel.app';
  const response = await requestPreflight(
    origin,
    { frontendUrl: '', frontendUrls: '' },
    'POST'
  );

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.match(response.headers.get('access-control-allow-methods'), /OPTIONS/i);
  assert.match(response.headers.get('access-control-allow-methods'), /POST/i);
  assert.match(response.headers.get('access-control-allow-headers'), /authorization/i);
  assert.match(response.headers.get('access-control-allow-headers'), /content-type/i);
  assert.notEqual(response.headers.get('access-control-allow-origin'), '*');
  assert.match(response.headers.get('vary'), /Origin/i);
});

test('allows localhost and IPv4 loopback development origins', async () => {
  const response = await requestPreflight('http://127.0.0.1:5173');

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://127.0.0.1:5173');
});

test('allows the approved production and preview origins for services and providers', async () => {
  const origins = [
    'https://one-call-service-d3r2.vercel.app',
    'https://one-call-service-d3r2-8mgaz0y2n-one-call-service.vercel.app',
  ];

  for (const origin of origins) {
    for (const path of ['/api/services', '/api/providers']) {
      const response = await requestApi(origin, path);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
      assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
    }
  }
});

test('the approved preview origin accepts credentialed POST preflight', async () => {
  const origin = 'https://one-call-service-d3r2-8mgaz0y2n-one-call-service.vercel.app';
  const response = await requestPreflight(origin, {}, 'POST');

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.match(response.headers.get('access-control-allow-methods'), /POST/i);
  assert.notEqual(response.headers.get('access-control-allow-origin'), '*');
});

test('allows only explicitly configured preview origins, not arbitrary Vercel subdomains', async () => {
  const approvedOrigin = 'https://preview-123.example.com';
  const approvedResponse = await requestPreflight(approvedOrigin, {
    frontendUrls: `https://other.example.com, ${approvedOrigin}`,
  });
  const unapprovedResponse = await requestPreflight('https://unapproved.vercel.app');

  assert.equal(approvedResponse.headers.get('access-control-allow-origin'), approvedOrigin);
  assert.equal(unapprovedResponse.headers.get('access-control-allow-origin'), null);
});

test('rejects invalid configured origins', () => {
  assert.throws(
    () => createCorsMiddleware({ frontendUrls: 'not-an-origin' }),
    /FRONTEND_URL and FRONTEND_URLS must contain valid HTTP\(S\) origins/
  );
});
