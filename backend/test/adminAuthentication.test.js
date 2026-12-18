import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import bcrypt from 'bcryptjs';
import AdminCredential from '../models/AdminCredential.js';
import adminRoutes from '../routes/adminRoutes.js';

const ENVIRONMENT_KEYS = ['ADMIN_EMAIL', 'ADMIN_PASSWORD_HASH', 'ADMIN_PASSWORD', 'JWT_SECRET'];

const setEnvironment = (values) => {
  for (const key of ENVIRONMENT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(values, key)) {
      if (values[key] === undefined) delete process.env[key];
      else process.env[key] = values[key];
    }
  }
};

const login = async (url, email = 'admin@example.test', password = 'stored-admin-password') => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return { response, body: await response.json() };
};

test('admin login uses a stored credential and only needs a valid hash to bootstrap a missing record', async () => {
  const originalEnvironment = Object.fromEntries(
    ENVIRONMENT_KEYS.map((key) => [key, process.env[key]])
  );
  const originalFindById = AdminCredential.findById;
  const originalFindByIdAndUpdate = AdminCredential.findByIdAndUpdate;
  const storedPasswordHash = await bcrypt.hash('stored-admin-password', 4);
  const bootstrapPasswordHash = await bcrypt.hash('bootstrap-admin-password', 4);
  let credential = { passwordHash: storedPasswordHash };
  let findByIdCalls = 0;
  let upsertCalls = 0;

  AdminCredential.findById = async (id) => {
    assert.equal(id, 'admin');
    findByIdCalls += 1;
    return credential;
  };
  AdminCredential.findByIdAndUpdate = async (id, update, options) => {
    assert.equal(id, 'admin');
    assert.equal(options.upsert, true);
    assert.match(update.$setOnInsert.passwordHash, /^\$2[aby]\$/);
    upsertCalls += 1;
    credential = { passwordHash: update.$setOnInsert.passwordHash };
    return credential;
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
      JWT_SECRET: 'admin-auth-test-secret',
    });
    let result = await login(url);
    assert.equal(result.response.status, 200);
    assert.equal(result.body.user.role, 'admin');
    assert.equal(upsertCalls, 0);
    result = await login(url, 'admin@example.test', 'incorrect-password');
    assert.equal(result.response.status, 401);

    setEnvironment({
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD_HASH: 'not-a-bcrypt-hash',
      JWT_SECRET: 'admin-auth-test-secret',
    });
    result = await login(url);
    assert.equal(result.response.status, 200);
    assert.equal(upsertCalls, 0);

    credential = null;
    setEnvironment({
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD_HASH: '',
      ADMIN_PASSWORD: '',
      JWT_SECRET: 'admin-auth-test-secret',
    });
    result = await login(url);
    assert.equal(result.response.status, 503);
    assert.equal(result.body.message, 'Admin login is unavailable');
    assert.equal(upsertCalls, 0);

    setEnvironment({
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD_HASH: '$2b$12$',
      ADMIN_PASSWORD: '',
      JWT_SECRET: 'admin-auth-test-secret',
    });
    result = await login(url);
    assert.equal(result.response.status, 503);
    assert.equal(upsertCalls, 0);

    credential = null;
    setEnvironment({
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD_HASH: '',
      ADMIN_PASSWORD: 'bootstrap-admin-password-plain',
      JWT_SECRET: 'admin-auth-test-secret',
    });
    result = await login(url, 'admin@example.test', 'bootstrap-admin-password-plain');
    assert.equal(result.response.status, 200);
    assert.equal(upsertCalls, 1);

    credential = null;
    setEnvironment({
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD_HASH: bootstrapPasswordHash,
      ADMIN_PASSWORD: '',
      JWT_SECRET: 'admin-auth-test-secret',
    });
    result = await login(url, 'admin@example.test', 'bootstrap-admin-password');
    assert.equal(result.response.status, 200);
    assert.equal(upsertCalls, 2);

    credential = { passwordHash: storedPasswordHash };
    setEnvironment({
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD_HASH: bootstrapPasswordHash,
      ADMIN_PASSWORD: '',
      JWT_SECRET: 'admin-auth-test-secret',
    });
    result = await login(url);
    assert.equal(result.response.status, 200);
    assert.equal(upsertCalls, 2);

    const readsBeforeInvalidConfiguration = findByIdCalls;
    setEnvironment({
      ADMIN_EMAIL: '',
      ADMIN_PASSWORD_HASH: bootstrapPasswordHash,
      JWT_SECRET: 'admin-auth-test-secret',
    });
    result = await login(url);
    assert.equal(result.response.status, 503);

    setEnvironment({
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD_HASH: bootstrapPasswordHash,
      JWT_SECRET: '',
    });
    result = await login(url);
    assert.equal(result.response.status, 503);
    assert.equal(findByIdCalls, readsBeforeInvalidConfiguration);

  } finally {
    await new Promise((resolve) => server.close(resolve));
    AdminCredential.findById = originalFindById;
    AdminCredential.findByIdAndUpdate = originalFindByIdAndUpdate;
    setEnvironment(originalEnvironment);
  }
});
