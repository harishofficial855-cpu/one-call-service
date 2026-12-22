import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  CashfreeConfigurationError,
  createCashfreeOrder,
  createProviderPaymentLink,
  getCashfreePaymentLink,
  splitEasySplitOrder,
  verifyCashfreeWebhookSignature,
} from '../services/cashfree.js';
import { isVerifiedProviderRegistrationLink } from '../controllers/providerRegistrationPaymentController.js';

const ENV_KEYS = [
  'CASHFREE_CLIENT_ID',
  'CASHFREE_CLIENT_SECRET',
  'CASHFREE_ENVIRONMENT',
  'CASHFREE_API_VERSION',
  'CASHFREE_RETURN_URL',
  'PUBLIC_API_URL',
];

const configureCashfree = () => {
  process.env.CASHFREE_CLIENT_ID = 'sandbox-client';
  process.env.CASHFREE_CLIENT_SECRET = 'sandbox-secret';
  process.env.CASHFREE_ENVIRONMENT = 'sandbox';
  process.env.CASHFREE_API_VERSION = '2026-01-01';
  process.env.CASHFREE_RETURN_URL = 'https://one-call.example/provider/registration/payment';
  process.env.PUBLIC_API_URL = 'https://api.one-call.example';
};

const restoreEnvironment = (original) => {
  ENV_KEYS.forEach((key) => {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  });
};

test('creates a Cashfree link for the fixed INR provider fee', async (t) => {
  const original = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  t.after(() => restoreEnvironment(original));
  configureCashfree();
  let request;

  const result = await createProviderPaymentLink({
    registrationId: '0123456789abcdef01234567',
    publicReference: 'a'.repeat(64),
    customerName: 'Test Provider',
    customerPhone: '+919999999999',
    customerEmail: 'provider@example.test',
    idempotencyKey: 'test-idempotency-key',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return {
        ok: true,
        json: async () => ({
          link_id: 'ocs-provider-0123456789abcdef01234567',
          cf_link_id: 'cashfree-link-id',
          link_amount: 1000,
          link_currency: 'INR',
          link_status: 'ACTIVE',
          link_url: 'https://payments-test.cashfree.com/link/test',
        }),
      };
    },
  });

  test('creates an INR checkout order with the configured webhook and caller return route', async (t) => {
    const original = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
    t.after(() => restoreEnvironment(original));
    configureCashfree();
    let request;
    const result = await createCashfreeOrder({
      orderId: 'ocs-service-order-123',
      amount: 149,
      customerId: '507f1f77bcf86cd799439011',
      customerName: 'Test Customer',
      customerPhone: '+919999999999',
      customerEmail: 'customer@example.test',
      note: 'Fan repair booking',
      tags: { booking_id: 'OCS-TEST' },
      idempotencyKey: 'service-order-idempotency',
      returnUrl: 'https://one-call.example/my-bookings',
      fetchImpl: async (url, options) => {
        request = { url, options };
        return {
          ok: true,
          json: async () => ({
            order_id: 'ocs-service-order-123',
            cf_order_id: 'cf-order-123',
            order_amount: 149,
            order_currency: 'INR',
            payment_session_id: 'payment-session-123',
            order_status: 'ACTIVE',
          }),
        };
      },
    });

    assert.equal(request.url, 'https://sandbox.cashfree.com/pg/orders');
    assert.equal(request.options.headers['x-idempotency-key'], 'service-order-idempotency');
    const payload = JSON.parse(request.options.body);
    assert.equal(payload.order_currency, 'INR');
    assert.equal(payload.order_amount, 149);
    assert.equal(payload.order_meta.notify_url, 'https://api.one-call.example/api/payments/cashfree/service/webhook');
    assert.equal(new URL(payload.order_meta.return_url).origin, 'https://one-call.example');
    assert.equal(new URL(payload.order_meta.return_url).pathname, '/my-bookings');
    assert.deepEqual(result, {
      orderId: 'ocs-service-order-123',
      cfOrderId: 'cf-order-123',
      paymentSessionId: 'payment-session-123',
      orderStatus: 'ACTIVE',
    });
  });

  test('submits provider commission allocation to Cashfree Easy Split with idempotency', async (t) => {
    const original = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
    t.after(() => restoreEnvironment(original));
    configureCashfree();
    let request;
    await splitEasySplitOrder({
      orderId: 'ocs-service-order-123',
      vendorId: 'ocs_vendor_123',
      vendorPercentage: 90,
      idempotencyKey: 'split-idempotency',
      fetchImpl: async (url, options) => {
        request = { url, options };
        return { ok: true, json: async () => ({ status: 'SUCCESS' }) };
      },
    });

    assert.equal(request.url, 'https://sandbox.cashfree.com/pg/easy-split/orders/ocs-service-order-123/split');
    assert.equal(request.options.method, 'POST');
    assert.equal(request.options.headers['x-idempotency-key'], 'split-idempotency');
    assert.deepEqual(JSON.parse(request.options.body), {
      split: [{ vendor_id: 'ocs_vendor_123', percentage: 90 }],
      disable_split: true,
    });
  });

  assert.equal(request.url, 'https://sandbox.cashfree.com/pg/links');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['x-idempotency-key'], 'test-idempotency-key');
  const payload = JSON.parse(request.options.body);
  assert.equal(payload.link_amount, 1000);
  assert.equal(payload.link_currency, 'INR');
  assert.equal(payload.link_partial_payments, false);
  assert.equal(payload.link_notes.registration_id, '0123456789abcdef01234567');
  assert.equal(result.paymentUrl, 'https://payments-test.cashfree.com/link/test');
});

test('rejects Cashfree checkout URLs outside the configured environment host', async (t) => {
  const original = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  t.after(() => restoreEnvironment(original));
  configureCashfree();

  await assert.rejects(
    createProviderPaymentLink({
      registrationId: '0123456789abcdef01234567',
      publicReference: 'a'.repeat(64),
      customerName: 'Test Provider',
      customerPhone: '+919999999999',
      customerEmail: 'provider@example.test',
      idempotencyKey: 'test-idempotency-key',
      fetchImpl: async () => ({
        ok: true,
        json: async () => ({
          link_id: 'ocs-provider-0123456789abcdef01234567',
          cf_link_id: 'cashfree-link-id',
          link_amount: 1000,
          link_currency: 'INR',
          link_status: 'ACTIVE',
          link_url: 'https://attacker.example/checkout',
        }),
      }),
    })
  );
});

test('retrieves only a correctly shaped provider registration link ID', async (t) => {
  const original = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  t.after(() => restoreEnvironment(original));
  configureCashfree();
  let requestUrl;

  await getCashfreePaymentLink('ocs-provider-0123456789abcdef01234567', async (url) => {
    requestUrl = url;
    return { ok: true, json: async () => ({ link_status: 'PAID' }) };
  });
  assert.equal(requestUrl, 'https://sandbox.cashfree.com/pg/links/ocs-provider-0123456789abcdef01234567');
  await assert.rejects(getCashfreePaymentLink('unrelated-link-id', async () => assert.fail('must not fetch')));
});

test('requires complete Cashfree configuration before making API calls', async (t) => {
  const original = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  t.after(() => restoreEnvironment(original));
  delete process.env.CASHFREE_CLIENT_ID;
  await assert.rejects(
    createProviderPaymentLink({ registrationId: '0123456789abcdef01234567' }),
    CashfreeConfigurationError
  );
});

test('verifies Cashfree signatures against the exact raw webhook bytes', () => {
  const rawBody = Buffer.from('{"type":"PAYMENT_LINK_EVENT"}');
  const timestamp = '1712345678901';
  const secret = 'cashfree-test-secret';
  const signature = createHmac('sha256', secret).update(timestamp).update(rawBody).digest('base64');

  assert.equal(verifyCashfreeWebhookSignature(rawBody, timestamp, signature, secret), true);
  assert.equal(verifyCashfreeWebhookSignature(Buffer.from(`${rawBody.toString()} `), timestamp, signature, secret), false);
  assert.equal(verifyCashfreeWebhookSignature(rawBody, timestamp, `${signature}junk`, secret), false);
  assert.equal(verifyCashfreeWebhookSignature(rawBody, 'timestamp', signature, secret), false);
});

test('marks only the matching fully paid INR registration link as verified', () => {
  const registration = {
    _id: '0123456789abcdef01234567',
    cashfreeLinkId: 'ocs-provider-0123456789abcdef01234567',
    cashfreeCfLinkId: 'cashfree-link-id',
  };
  const paidLink = {
    link_id: registration.cashfreeLinkId,
    cf_link_id: registration.cashfreeCfLinkId,
    link_notes: { registration_id: registration._id },
    link_status: 'PAID',
    link_currency: 'INR',
    link_amount: 1000,
    link_amount_paid: 1000,
    link_partial_payments: false,
  };

  assert.equal(isVerifiedProviderRegistrationLink(registration, paidLink), true);
  assert.equal(isVerifiedProviderRegistrationLink(registration, { ...paidLink, link_amount_paid: 999 }), false);
  assert.equal(isVerifiedProviderRegistrationLink(registration, { ...paidLink, link_currency: 'USD' }), false);
  assert.equal(isVerifiedProviderRegistrationLink(registration, { ...paidLink, link_status: 'ACTIVE' }), false);
  assert.equal(isVerifiedProviderRegistrationLink(registration, { ...paidLink, link_notes: { registration_id: 'other' } }), false);
});
