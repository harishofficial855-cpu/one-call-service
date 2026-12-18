import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import AdminCredential from '../models/AdminCredential.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { activeAdminMiddleware } from '../middleware/activeAdmin.js';
import { signJwtToken } from '../utils/jwt.js';

test('verification routes require admin auth and active admin credential', async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalFindById = AdminCredential.findById;
  process.env.JWT_SECRET = 'provider-verification-auth-test';
  AdminCredential.findById = () => ({
    select: () => ({
      lean: async () => ({ _id: 'admin', passwordHash: '$2b$12$valid-length-placeholder-hash-with-exact-length-0000000' }),
    }),
  });

  const app = express();
  app.get('/verification',
    authMiddleware,
    activeAdminMiddleware,
    roleMiddleware('admin'),
    (_req, res) => res.status(200).json({ success: true })
  );
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const url = `http://127.0.0.1:${server.address().port}/verification`;
    const noToken = await fetch(url);
    assert.equal(noToken.status, 401);

    const providerToken = signJwtToken({ id: 'provider-1', role: 'provider' });
    const providerResponse = await fetch(url, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    assert.equal(providerResponse.status, 403);

    const adminToken = signJwtToken({ id: 'admin', role: 'admin' });
    const adminResponse = await fetch(url, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminResponse.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    AdminCredential.findById = originalFindById;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
