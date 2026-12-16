import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createCorsMiddleware } from '../middleware/cors.js';

const requestPreflight = async (origin, options = {}, method = 'POST') => {
  const app = express();
  app.use(createCorsMiddleware(options));
  app.post('/api/admin/login', (req, res) => res.sendStatus(200));
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    return await fetch(`http://127.0.0.1:${server.address().port}/api/admin/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': method,
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

test('allows production admin preflight only from the exact Vercel origin', async () => {
  const origin = 'https://one-call-service-d3r2.vercel.app';
  const response = await requestPreflight(origin, { frontendUrl: '', frontendUrls: '' });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.match(response.headers.get('access-control-allow-methods'), /POST/i);
  assert.match(response.headers.get('access-control-allow-methods'), /OPTIONS/i);
  assert.match(response.headers.get('access-control-allow-headers'), /authorization/i);
  assert.match(response.headers.get('access-control-allow-headers'), /content-type/i);
  assert.notEqual(response.headers.get('access-control-allow-origin'), '*');
  assert.match(response.headers.get('vary'), /Origin/i);
});

test('does not grant credentialed CORS to arbitrary Vercel origins', async () => {
  const response = await requestPreflight(
    'https://unrelated-project.vercel.app',
    { frontendUrl: '', frontendUrls: '' }
  );

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});
