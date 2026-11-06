import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { signJwtToken, validateJwtConfiguration } from '../utils/jwt.js';

const withEnvironment = (values, callback) => {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]])
  );

  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }

  try {
    callback();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

test('signs and verifies customer, provider, and admin tokens with the configured expiry', () => {
  withEnvironment(
    { JWT_SECRET: 'test-secret', JWT_EXPIRES_IN: '7d', JWT_EXPIRE: undefined },
    () => {
      for (const role of ['customer', 'provider', 'admin']) {
        const token = signJwtToken({ id: `test-${role}`, role });
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        assert.equal(decoded.role, role);
        assert.equal(decoded.exp - decoded.iat, 604800);
      }
    }
  );
});

test('accepts a numeric expiry as seconds and falls back to the legacy variable', () => {
  withEnvironment(
    { JWT_SECRET: 'test-secret', JWT_EXPIRES_IN: '3600', JWT_EXPIRE: undefined },
    () => {
      const token = signJwtToken({ id: 'test-user' });
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      assert.equal(decoded.exp - decoded.iat, 3600);
    }
  );

  withEnvironment(
    { JWT_SECRET: 'test-secret', JWT_EXPIRES_IN: undefined, JWT_EXPIRE: '12h' },
    () => {
      const token = signJwtToken({ id: 'test-user' });
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      assert.equal(decoded.exp - decoded.iat, 43200);
    }
  );
});

test('uses a seven-day default and reports missing or invalid JWT configuration', () => {
  withEnvironment(
    { JWT_SECRET: 'test-secret', JWT_EXPIRES_IN: undefined, JWT_EXPIRE: undefined },
    () => {
      const token = signJwtToken({ id: 'test-user' });
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      assert.equal(decoded.exp - decoded.iat, 604800);
    }
  );

  withEnvironment(
    { JWT_SECRET: 'test-secret', JWT_EXPIRES_IN: 'not-a-duration', JWT_EXPIRE: undefined },
    () => {
      assert.throws(() => signJwtToken({ id: 'test-user' }), /Invalid JWT_EXPIRES_IN/);
      assert.throws(() => validateJwtConfiguration(), /Invalid JWT_EXPIRES_IN/);
    }
  );

  withEnvironment(
    { JWT_SECRET: undefined, JWT_EXPIRES_IN: '7d', JWT_EXPIRE: undefined },
    () => {
      assert.throws(() => signJwtToken({ id: 'test-user' }), /JWT_SECRET must be configured/);
      assert.throws(() => validateJwtConfiguration(), /JWT_SECRET must be configured/);
    }
  );
});
