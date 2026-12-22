import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import bcrypt from 'bcryptjs';
import AdminCredential from '../models/AdminCredential.js';
import adminRoutes from '../routes/adminRoutes.js';

const ENVIRONMENT_KEYS = [
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD_HASH',
  'ADMIN_PASSWORD',
  'JWT_SECRET',
  'RESEND_API_KEY',
  'RESEND_FROM_EMAIL',
  'NODE_ENV',
];

const setEnvironment = (values) => {
  for (const key of ENVIRONMENT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(values, key)) {
      if (values[key] === undefined) delete process.env[key];
      else process.env[key] = values[key];
    }
  }
};

const confirmPassword = async (url, code, newPassword = 'new-admin-password-12') => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@example.test',
      code,
      newPassword,
    }),
  });
  return { response, body: await response.json() };
};

test('admin password reset rejects invalid, expired, and accepts a valid OTP', async () => {
  const originalEnvironment = Object.fromEntries(
    ENVIRONMENT_KEYS.map((key) => [key, process.env[key]])
  );
  const originalFindById = AdminCredential.findById;
  const originalFindOneAndUpdate = AdminCredential.findOneAndUpdate;
  const originalUpdateOne = AdminCredential.updateOne;
  let credential;

  AdminCredential.findById = async (id) => {
    assert.equal(id, 'admin');
    return credential;
  };
  AdminCredential.findOneAndUpdate = async (filter, update) => {
    assert.equal(filter._id, 'admin');
    if (update.$set?.passwordHash) {
      credential = {
        ...credential,
        passwordHash: update.$set.passwordHash,
        resetCodeAttempts: 0,
      };
      delete credential.resetCodeHash;
      delete credential.resetCodeExpiresAt;
      return credential;
    }
    return credential;
  };
  AdminCredential.updateOne = async () => ({ acknowledged: true, modifiedCount: 1 });

  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const url = `http://127.0.0.1:${server.address().port}/api/admin/password-reset/confirm`;

    setEnvironment({
      ADMIN_EMAIL: 'admin@example.test',
      JWT_SECRET: 'admin-reset-test-secret',
      NODE_ENV: 'test',
    });

    credential = {
      passwordHash: await bcrypt.hash('old-admin-password', 4),
      resetCodeHash: await bcrypt.hash('123456', 4),
      resetCodeExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      resetCodeAttempts: 0,
    };
    let result = await confirmPassword(url, '654321');
    assert.equal(result.response.status, 400);
    assert.equal(result.body.message, 'Invalid or expired reset code.');

    credential.resetCodeExpiresAt = new Date(Date.now() - 1000);
    result = await confirmPassword(url, '123456');
    assert.equal(result.response.status, 400);
    assert.equal(result.body.message, 'Invalid or expired reset code.');

    credential.resetCodeHash = await bcrypt.hash('123456', 4);
    credential.resetCodeExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    credential.resetCodeAttempts = 0;
    result = await confirmPassword(url, '123456');
    assert.equal(result.response.status, 200);
    assert.equal(result.body.success, true);
    assert.equal(await bcrypt.compare('new-admin-password-12', credential.passwordHash), true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    AdminCredential.findById = originalFindById;
    AdminCredential.findOneAndUpdate = originalFindOneAndUpdate;
    AdminCredential.updateOne = originalUpdateOne;
    setEnvironment(originalEnvironment);
  }
});
