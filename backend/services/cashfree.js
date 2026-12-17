import { createHmac, timingSafeEqual } from 'node:crypto';

export const PROVIDER_REGISTRATION_FEE = 1000;
const CASHFREE_API_VERSION_DEFAULT = '2026-01-01';

export class CashfreeConfigurationError extends Error {
  constructor() {
    super('Cashfree provider registration payments are not configured.');
    this.name = 'CashfreeConfigurationError';
    this.statusCode = 503;
  }
}

export class CashfreeApiError extends Error {
  constructor() {
    super('Cashfree could not process the payment request.');
    this.name = 'CashfreeApiError';
    this.statusCode = 502;
  }
}

const getCashfreeConfig = () => {
  const clientId = process.env.CASHFREE_CLIENT_ID?.trim();
  const clientSecret = process.env.CASHFREE_CLIENT_SECRET?.trim();
  const environment = process.env.CASHFREE_ENVIRONMENT?.trim().toLowerCase();
  const returnUrl = process.env.CASHFREE_RETURN_URL?.trim();
  const publicApiUrl = process.env.PUBLIC_API_URL?.trim();
  const apiVersion = process.env.CASHFREE_API_VERSION?.trim() || CASHFREE_API_VERSION_DEFAULT;

  if (
    !clientId || !clientSecret ||
    !['sandbox', 'production'].includes(environment) ||
    !returnUrl || !publicApiUrl
  ) {
    throw new CashfreeConfigurationError();
  }

  let parsedReturnUrl;
  let parsedPublicApiUrl;
  try {
    parsedReturnUrl = new URL(returnUrl);
    parsedPublicApiUrl = new URL(publicApiUrl);
  } catch {
    throw new CashfreeConfigurationError();
  }

  if (
    parsedReturnUrl.protocol !== 'https:' ||
    parsedPublicApiUrl.protocol !== 'https:' ||
    parsedReturnUrl.username || parsedReturnUrl.password ||
    parsedPublicApiUrl.username || parsedPublicApiUrl.password
  ) {
    throw new CashfreeConfigurationError();
  }

  return {
    clientId,
    clientSecret,
    apiVersion,
    environment,
    returnUrl: parsedReturnUrl.toString(),
    publicApiUrl: parsedPublicApiUrl.origin,
    baseUrl: environment === 'production'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg',
  };
};

const cashfreeRequest = async (path, { method = 'GET', body, idempotencyKey, fetchImpl = fetch } = {}) => {
  const config = getCashfreeConfig();
  let response;
  try {
    response = await fetchImpl(`${config.baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': config.apiVersion,
        'x-client-id': config.clientId,
        'x-client-secret': config.clientSecret,
        ...(idempotencyKey ? { 'x-idempotency-key': idempotencyKey } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new CashfreeApiError();
  }

  if (!response.ok) throw new CashfreeApiError(response.status);
  try {
    return await response.json();
  } catch {
    throw new CashfreeApiError();
  }
};

export const createProviderPaymentLink = async ({
  registrationId,
  publicReference,
  customerName,
  customerPhone,
  customerEmail,
  idempotencyKey,
  fetchImpl,
}) => {
  const config = getCashfreeConfig();
  const linkId = `ocs-provider-${registrationId}`;
  const returnUrl = new URL(config.returnUrl);
  returnUrl.hash = new URLSearchParams({ ref: publicReference }).toString();

  const response = await cashfreeRequest('/links', {
    method: 'POST',
    idempotencyKey,
    fetchImpl,
    body: {
      link_id: linkId,
      link_amount: PROVIDER_REGISTRATION_FEE,
      link_currency: 'INR',
      link_purpose: 'One Call Service provider registration fee',
      link_partial_payments: false,
      link_expiry_time: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      link_notify: { send_email: true, send_sms: true },
      link_auto_reminders: false,
      customer_details: {
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
      },
      link_meta: {
        notify_url: `${config.publicApiUrl}/api/payments/cashfree/provider-registration/webhook`,
        return_url: returnUrl.toString(),
      },
      link_notes: { registration_id: String(registrationId) },
    },
  });

  let linkUrl;
  try {
    linkUrl = typeof response.link_url === 'string' ? new URL(response.link_url) : null;
  } catch {
    throw new CashfreeApiError();
  }
  const expectedHosts = config.environment === 'production'
    ? ['payments.cashfree.com']
    : ['payments-test.cashfree.com'];
  if (
    response.link_id !== linkId ||
    Number(response.link_amount) !== PROVIDER_REGISTRATION_FEE ||
    response.link_currency !== 'INR' ||
    response.link_status !== 'ACTIVE' ||
    !linkUrl || linkUrl.protocol !== 'https:' || !expectedHosts.includes(linkUrl.hostname)
  ) {
    throw new CashfreeApiError();
  }

  return {
    linkId,
    cfLinkId: response.cf_link_id,
    paymentUrl: linkUrl.toString(),
  };
};

export const getCashfreePaymentLink = async (linkId, fetchImpl) => {
  if (typeof linkId !== 'string' || !/^ocs-provider-[a-f\d]{24}$/i.test(linkId)) {
    throw new CashfreeApiError();
  }
  return cashfreeRequest(`/links/${encodeURIComponent(linkId)}`, { fetchImpl });
};

export const verifyCashfreeWebhookSignature = (rawBody, timestamp, signature, secret) => {
  if (
    !Buffer.isBuffer(rawBody) ||
    typeof timestamp !== 'string' ||
    !/^\d{10,16}$/.test(timestamp) ||
    typeof signature !== 'string' ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(signature) ||
    typeof secret !== 'string' ||
    !secret
  ) {
    return false;
  }

  const expected = createHmac('sha256', secret)
    .update(timestamp)
    .update(rawBody)
    .digest();
  let actual;
  try {
    actual = Buffer.from(signature, 'base64');
  } catch {
    return false;
  }
  return actual.toString('base64') === signature &&
    actual.length === expected.length &&
    timingSafeEqual(actual, expected);
};
