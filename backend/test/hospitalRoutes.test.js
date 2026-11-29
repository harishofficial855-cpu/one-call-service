import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { signJwtToken } from '../utils/jwt.js';
import hospitalRoutes from '../routes/hospitalRoutes.js';

test('hospital and admin routes reject missing or unrelated account roles', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'hospital-route-test-secret';
  const app = express();
  app.use('/api/hospitals', hospitalRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}/api/hospitals`;
    const requests = [
      { path: '/requests', token: null, status: 401 },
      { path: '/requests', token: signJwtToken({ id: 'customer-1', role: 'customer' }), status: 403 },
      { path: '/requests', token: signJwtToken({ id: 'admin-1', role: 'admin' }), status: 403 },
      { path: '/admin/requests', token: signJwtToken({ id: 'hospital-1', role: 'hospital' }), status: 403 },
    ];

    for (const request of requests) {
      const response = await fetch(`${baseUrl}${request.path}`, {
        headers: request.token ? { Authorization: `Bearer ${request.token}` } : {},
      });
      assert.equal(response.status, request.status, request.path);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
