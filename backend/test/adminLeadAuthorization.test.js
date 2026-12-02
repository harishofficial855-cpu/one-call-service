import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { signJwtToken } from '../utils/jwt.js';
import adminLeadRoutes from '../routes/adminLeadRoutes.js';

test('lead analytics routes reject unrelated roles and require admin authentication', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'lead-role-authorization-test';
  const app = express();
  app.use('/api/admin', adminLeadRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const url = `http://127.0.0.1:${server.address().port}/api/admin/leads`;
    const noToken = await fetch(url);
    const providerToken = signJwtToken({ id: 'provider-1', role: 'provider' });
    const providerAccess = await fetch(url, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    assert.equal(noToken.status, 401);
    assert.equal(providerAccess.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
