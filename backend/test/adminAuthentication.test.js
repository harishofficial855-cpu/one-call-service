import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import bcrypt from 'bcryptjs';
import AdminCredential from '../models/AdminCredential.js';
import adminRoutes from '../routes/adminRoutes.js';

const ENV_KEYS = ['ADMIN_EMAIL', 'ADMIN_PASSWORD_HASH', 'JWT_SECRET'];

const setEnvironment = (values) => {
  for (const key of ENV_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(values, key)) continue;
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }
};

const postLogin = async (url, password = 'existing-password') => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@example.test', password }),
  });
  return { response, body: await response.json() };
};

test('uses an existing admin credential without requiring or replacing a bootstrap hash', async () => {
  const oldEnvironment = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  const originalFindById = AdminCredential.findById;
  const originalFindByIdAndUpdate = AdminCredential.findByIdAndUpdate;
  const passwordHash = await bcrypt.hash('existing-password', 4);
  let credential = { passwordHash };
  let upsertCount = 0;
  let credentialReadCount = 0;

  AdminCredential.findById = async () => {
    credentialReadCount += 1;
    return credential;
  };
  AdminCredential.findByIdAndUpdate = async () => {
    upsertCount += 1;
    throw new Error('Unexpected credential upsert');
  };

  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const url = `http://127.0.0.1:${server.address().port}/api/admin/login`;
    setEnvironment({
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD_HASH: '',
      JWT_SECRET: 'local-admin-test-secret',
    });

    let result = await postLogin(url);
    assert.equal(result.response.status, 200);
    assert.equal(result.body.user.role, 'admin');
    assert.equal(upsertCount, 0);

    credential = null;
    result = await postLogin(url);
    assert.equal(result.response.status, 503);
    assert.equal(result.body.message, 'Admin login is unavailable');
    assert.equal(upsertCount, 0);

    const readsBeforeInvalidConfiguration = credentialReadCount;
    setEnvironment({
      ADMIN_EMAIL: '',
      ADMIN_PASSWORD_HASH: '',
      JWT_SECRET: 'local-admin-test-secret',
    });
    result = await postLogin(url);
    assert.equal(result.response.status, 503);
    assert.equal(upsertCount, 0);
    assert.equal(credentialReadCount, readsBeforeInvalidConfiguration);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    AdminCredential.findById = originalFindById;
    AdminCredential.findByIdAndUpdate = originalFindByIdAndUpdate;
    setEnvironment(oldEnvironment);
  }
});
