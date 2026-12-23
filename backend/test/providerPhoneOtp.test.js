import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  normalizeProviderPhone,
  ProviderPhoneOtpError,
  sendProviderPhoneOtp,
  verifyProviderPhoneOtp,
} from '../services/providerPhoneOtp.js';
import ProviderPhoneVerification from '../models/ProviderPhoneVerification.js';
import {
  consumeProviderPhoneVerification,
  createProviderPhoneVerification,
} from '../services/providerPhoneVerification.js';

const MSG91_ENV_KEYS = ['MSG91_AUTH_KEY', 'MSG91_OTP_TEMPLATE_ID'];

const preserveEnvironment = () => Object.fromEntries(MSG91_ENV_KEYS.map((key) => [key, process.env[key]]));
const restoreEnvironment = (values) => MSG91_ENV_KEYS.forEach((key) => {
  if (values[key] === undefined) delete process.env[key];
  else process.env[key] = values[key];
});

test('normalizes Indian mobile numbers for MSG91 and rejects invalid numbers', () => {
  assert.equal(normalizeProviderPhone('9876543210'), '919876543210');
  assert.equal(normalizeProviderPhone('+91 98765-43210'), '919876543210');
  assert.equal(normalizeProviderPhone('00123456789'), null);
});

test('sends and verifies provider OTP only through the configured MSG91 API', async (t) => {
  const previous = preserveEnvironment();
  t.after(() => restoreEnvironment(previous));
  process.env.MSG91_AUTH_KEY = 'test-auth-key';
  process.env.MSG91_OTP_TEMPLATE_ID = 'test-template';
  const calls = [];
  const fetchMock = async (url, options) => {
    calls.push({ url: new URL(url), options });
    return { ok: true, status: 200, json: async () => ({ type: 'success' }) };
  };

  await sendProviderPhoneOtp('9876543210', fetchMock);
  assert.equal(calls[0].url.pathname, '/api/v5/otp');
  assert.equal(calls[0].url.searchParams.get('mobile'), '919876543210');
  assert.equal(calls[0].url.searchParams.get('template_id'), 'test-template');
  assert.equal(calls[0].url.searchParams.has('authkey'), false);
  assert.equal(calls[0].options.headers.authkey, 'test-auth-key');

  assert.equal(await verifyProviderPhoneOtp('+91 9876543210', '123456', fetchMock), true);
  assert.equal(calls[1].url.pathname, '/api/v5/otp/verify');
  assert.equal(calls[1].url.searchParams.get('mobile'), '919876543210');
  assert.equal(calls[1].url.searchParams.get('otp'), '123456');
  assert.equal(calls[1].options.headers.authkey, 'test-auth-key');
});

test('rejects invalid OTP values and reports missing MSG91 configuration', async (t) => {
  const previous = preserveEnvironment();
  t.after(() => restoreEnvironment(previous));
  delete process.env.MSG91_AUTH_KEY;
  delete process.env.MSG91_OTP_TEMPLATE_ID;
  let fetchCalled = false;
  await assert.rejects(
    sendProviderPhoneOtp('9876543210', async () => { fetchCalled = true; }),
    (error) => error instanceof ProviderPhoneOtpError && error.statusCode === 503
  );
  assert.equal(await verifyProviderPhoneOtp('9876543210', '12', async () => { fetchCalled = true; }), false);
  assert.equal(fetchCalled, false);
});

test('phone verification challenges store only a hash and are consumed once', async (t) => {
  const originalCreate = ProviderPhoneVerification.create;
  const originalFindOneAndUpdate = ProviderPhoneVerification.findOneAndUpdate;
  t.after(() => {
    ProviderPhoneVerification.create = originalCreate;
    ProviderPhoneVerification.findOneAndUpdate = originalFindOneAndUpdate;
  });
  let record;
  let consumed = false;
  ProviderPhoneVerification.create = async (value) => { record = value; return value; };
  ProviderPhoneVerification.findOneAndUpdate = async (filter) => {
    assert.equal(filter.phone, '+91 9876543210');
    assert.equal(filter.tokenHash, record.tokenHash);
    assert.ok(filter.expiresAt.$gt instanceof Date);
    if (consumed) return null;
    consumed = true;
    return { _id: 'verification' };
  };

  const token = await createProviderPhoneVerification('+91 9876543210', new Date('2026-01-01T00:00:00Z'));
  assert.equal(record.tokenHash, createHash('sha256').update(token).digest('hex'));
  assert.equal(record.expiresAt.toISOString(), '2026-01-01T00:15:00.000Z');
  const now = new Date('2026-01-01T00:01:00Z');
  assert.equal(await consumeProviderPhoneVerification('+91 9876543210', token, now), true);
  assert.equal(await consumeProviderPhoneVerification('+91 9876543210', token, now), false);
});
