import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mediaRoutes from '../routes/mediaRoutes.js';
import { errorMiddleware } from '../middleware/errorHandler.js';
import { signJwtToken } from '../utils/jwt.js';

test('service image upload routes reject non-provider and non-admin callers', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'service-image-auth-test-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const app = express();
  app.use('/api/media', mediaRoutes);
  app.use(errorMiddleware);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/media`;
  const customerToken = signJwtToken({ id: 'customer-account', role: 'customer' });
  const deniedProviderUpload = await fetch(`${baseUrl}/provider/services/507f1f77bcf86cd799439011/image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(deniedProviderUpload.status, 403);

  const deniedAdminUpload = await fetch(`${baseUrl}/admin/upload/service-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(deniedAdminUpload.status, 403);

  const deniedAdminServiceImage = await fetch(`${baseUrl}/admin/services/507f1f77bcf86cd799439011/image`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${customerToken}` },
  });
  assert.equal(deniedAdminServiceImage.status, 403);

  const unauthenticatedDelete = await fetch(`${baseUrl}/provider/services/507f1f77bcf86cd799439011/image`, {
    method: 'DELETE',
  });
  assert.equal(unauthenticatedDelete.status, 401);
});
