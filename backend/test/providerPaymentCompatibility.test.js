import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import ProviderRegistration from '../models/ProviderRegistration.js';
import User from '../models/User.js';
import authRoutes from '../routes/authRoutes.js';
import providerRoutes from '../routes/providerRoutes.js';
import { signJwtToken } from '../utils/jwt.js';
import { isProviderRegistrationPaymentSatisfied } from '../services/providerPaymentEligibility.js';

test('legacy providers can log in and manage bookings while pending providers are blocked', async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalUserFindOne = User.findOne;
  const originalUserFindById = User.findById;
  const originalUserFind = User.find;
  const originalProviderFindOne = Provider.findOne;
  const originalBookingFind = Booking.find;
  const originalProviderSave = Provider.prototype.save;
  const originalRegistrationCreate = ProviderRegistration.create;
  const originalFetch = globalThis.fetch;
  const cashfreeKeys = [
    'CASHFREE_CLIENT_ID',
    'CASHFREE_CLIENT_SECRET',
    'CASHFREE_ENVIRONMENT',
    'CASHFREE_RETURN_URL',
    'PUBLIC_API_URL',
  ];
  const previousCashfreeConfig = Object.fromEntries(cashfreeKeys.map((key) => [key, process.env[key]]));
  const userId = '507f1f77bcf86cd799439011';
  let paymentStatus;
  let creatingProfile = false;
  let createdRegistration;

  const user = {
    _id: userId,
    name: 'Provider Example',
    email: 'provider@example.test',
    phone: '+919000000000',
    role: 'provider',
    approvalStatus: 'Approved',
    isActive: true,
    matchPassword: async () => true,
  };
  const getProvider = () => ({
    _id: '507f1f77bcf86cd799439012',
    userId,
    isActive: true,
    isVerified: true,
    ...(paymentStatus === undefined ? {} : { registrationPaymentStatus: paymentStatus }),
  });
  const queryFor = (result) => ({
    select: async () => result,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  });

  User.findOne = () => queryFor(user);
  User.findById = () => queryFor(user);
  User.find = () => ({ select: async () => [] });
  Provider.findOne = () => queryFor(creatingProfile ? null : getProvider());
  Booking.find = () => ({
    populate() { return this; },
    sort() { return this; },
    lean: async () => [],
  });
  Provider.prototype.save = async function saveProvider() {
    return this;
  };
  ProviderRegistration.create = async (values) => {
    createdRegistration = {
      _id: '507f1f77bcf86cd799439013',
      ...values,
      save: async function saveRegistration() { return this; },
    };
    return createdRegistration;
  };
  process.env.JWT_SECRET = 'provider-payment-compatibility-test-secret';
  process.env.CASHFREE_CLIENT_ID = 'test-client-id';
  process.env.CASHFREE_CLIENT_SECRET = 'test-client-secret';
  process.env.CASHFREE_ENVIRONMENT = 'sandbox';
  process.env.CASHFREE_RETURN_URL = 'https://onecall.example/provider/registration-payment';
  process.env.PUBLIC_API_URL = 'https://api.example.test';
  globalThis.fetch = async (input, options) => {
    const url = typeof input === 'string' ? input : input.url;
    if (url.startsWith('http://127.0.0.1:')) return originalFetch(input, options);
    const body = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({
        link_id: body.link_id,
        link_amount: body.link_amount,
        link_currency: body.link_currency,
        link_status: 'ACTIVE',
        link_url: 'https://payments-test.cashfree.com/provider-registration',
        cf_link_id: 'cf-link-test',
      }),
    };
  };

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/providers', providerRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const token = signJwtToken({ id: userId, role: 'provider' });
    const login = () => fetch(`${baseUrl}/api/auth/provider/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password: 'valid-test-password' }),
    });
    const bookings = () => fetch(`${baseUrl}/api/providers/bookings`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    paymentStatus = undefined;
    assert.equal((await login()).status, 200);
    assert.equal((await bookings()).status, 200);

    creatingProfile = true;
    const profileResponse = await fetch(`${baseUrl}/api/providers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ serviceCategory: 'Plumber', location: 'Warangal' }),
    });
    assert.equal(profileResponse.status, 201);
    const { provider: createdProvider, payment } = await profileResponse.json();
    assert.equal(createdProvider.registrationPaymentStatus, 'Pending');
    assert.equal(createdRegistration.paymentStatus, 'Pending');
    assert.equal(payment.status, 'Pending');
    assert.equal(payment.amount, 1000);
    assert.equal(payment.paymentUrl, 'https://payments-test.cashfree.com/provider-registration');

    creatingProfile = false;
    paymentStatus = createdProvider.registrationPaymentStatus;
    assert.equal((await login()).status, 403);
    assert.equal((await bookings()).status, 403);

    paymentStatus = 'Paid';
    assert.equal((await login()).status, 200);
    assert.equal((await bookings()).status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    User.findOne = originalUserFindOne;
    User.findById = originalUserFindById;
    User.find = originalUserFind;
    Provider.findOne = originalProviderFindOne;
    Booking.find = originalBookingFind;
    Provider.prototype.save = originalProviderSave;
    ProviderRegistration.create = originalRegistrationCreate;
    globalThis.fetch = originalFetch;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
    for (const key of cashfreeKeys) {
      if (previousCashfreeConfig[key] === undefined) delete process.env[key];
      else process.env[key] = previousCashfreeConfig[key];
    }
  }
});

test('provider payment eligibility only grants legacy missing, paid, or not-required statuses', () => {
  assert.equal(isProviderRegistrationPaymentSatisfied({}), true);
  assert.equal(isProviderRegistrationPaymentSatisfied({ registrationPaymentStatus: undefined }), true);
  assert.equal(isProviderRegistrationPaymentSatisfied({ registrationPaymentStatus: 'Paid' }), true);
  assert.equal(isProviderRegistrationPaymentSatisfied({ registrationPaymentStatus: 'NotRequired' }), true);
  assert.equal(isProviderRegistrationPaymentSatisfied({ registrationPaymentStatus: 'Pending' }), false);
  assert.equal(isProviderRegistrationPaymentSatisfied({ registrationPaymentStatus: 'Failed' }), false);
  assert.equal(isProviderRegistrationPaymentSatisfied({ registrationPaymentStatus: null }), false);
  assert.equal(isProviderRegistrationPaymentSatisfied(null), false);
});
