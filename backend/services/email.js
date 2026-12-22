import { Resend } from 'resend';
import { randomInt } from 'node:crypto';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class EmailDeliveryError extends Error {
  constructor(code = 'RESEND_DELIVERY_ERROR', providerCode = null, providerStatusCode = null, providerName = null) {
    super('Resend email delivery failed');
    this.name = 'EmailDeliveryError';
    this.code = code;
    this.providerCode = providerCode;
    this.providerStatusCode = providerStatusCode;
    this.providerName = providerName;
  }
}

export const ADMIN_RESET_CODE_EXPIRY_MS = 10 * 60 * 1000;

export const generateAdminResetCode = () =>
  String(randomInt(0, 1000000)).padStart(6, '0');

const getResendConfiguration = () => {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();

  if (!apiKey || !from) {
    return null;
  }

  return { apiKey, from };
};

export const getEmailConfigurationStatus = () => {
  const apiKeySet = Boolean(process.env.RESEND_API_KEY?.trim());
  const senderSet = Boolean(process.env.RESEND_FROM_EMAIL?.trim());
  const sender = process.env.RESEND_FROM_EMAIL?.trim() || '';
  const onboardingSender = /@resend\.dev$/i.test(sender);
  const productionOnboardingSender = process.env.NODE_ENV === 'production' && onboardingSender;

  return {
    apiKeySet,
    senderSet,
    productionOnboardingSender,
    configured: apiKeySet && senderSet && !productionOnboardingSender,
  };
};

export const isEmailConfigured = () => getEmailConfigurationStatus().configured;

export const sendAdminPasswordResetCode = async (email, code, createClient = (apiKey) => new Resend(apiKey)) => {
  const configuration = getResendConfiguration();
  if (!configuration) {
    throw new Error('Resend configuration is incomplete');
  }

  const expectedAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const recipient = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!EMAIL_PATTERN.test(recipient)) {
    throw new EmailDeliveryError('INVALID_RECIPIENT');
  }
  if (!expectedAdminEmail || recipient !== expectedAdminEmail) {
    throw new EmailDeliveryError('ADMIN_RECIPIENT_MISMATCH');
  }
  if (process.env.NODE_ENV === 'production' && /@resend\.dev$/i.test(configuration.from)) {
    throw new EmailDeliveryError('RESEND_TEST_SENDER_IN_PRODUCTION');
  }

  const resend = createClient(configuration.apiKey);
  try {
    const { data, error } = await resend.emails.send({
      from: configuration.from,
      to: recipient,
      subject: 'One Call Service admin password reset',
      text: `Your admin password reset code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`,
      html: `<p>Your admin password reset code is <strong>${code}</strong>. It expires in 10 minutes. If you did not request this, ignore this email.</p>`,
    });

    if (error) {
      const providerCode = typeof error.code === 'string'
        ? error.code
        : typeof error.name === 'string'
          ? error.name
          : null;
      const providerStatusCode = Number.isInteger(error.statusCode) ? error.statusCode : null;
      const providerName = typeof error.name === 'string' ? error.name : null;
      throw new EmailDeliveryError(
        'RESEND_PROVIDER_REJECTED',
        providerCode,
        providerStatusCode,
        providerName
      );
    }
    if (!data?.id) {
      throw new EmailDeliveryError('RESEND_RESPONSE_MISSING_ID');
    }
    return data;
  } catch (error) {
    if (error instanceof EmailDeliveryError) throw error;
    const providerCode = typeof error?.code === 'string' ? error.code : null;
    const providerStatusCode = Number.isInteger(error?.statusCode) ? error.statusCode : null;
    const providerName = typeof error?.name === 'string' ? error.name : null;
    throw new EmailDeliveryError(
      'RESEND_REQUEST_FAILED',
      providerCode,
      providerStatusCode,
      providerName
    );
  }
};

export const sendCustomerPasswordReset = async (email, resetUrl, createClient = (apiKey) => new Resend(apiKey)) => {
  const configuration = getResendConfiguration();
  if (!configuration) throw new Error('Resend configuration is incomplete');

  const resend = createClient(configuration.apiKey);
  const { error } = await resend.emails.send({
    from: configuration.from,
    to: email,
    subject: 'Reset your One Call Service password',
    text: `Use this link to reset your password. The link expires in one hour: ${resetUrl}. If you did not request this, ignore this email.`,
    html: `<p><a href="${resetUrl}">Reset your One Call Service password</a></p><p>This link expires in one hour. If you did not request this, ignore this email.</p>`,
  });
  if (error) throw new Error('Resend email delivery failed');
};

export const sendProviderLeadNotification = async (email, lead, createClient = (apiKey) => new Resend(apiKey)) => {
  const configuration = getResendConfiguration();
  if (!configuration) throw new Error('Resend configuration is incomplete');

  const action = lead.action === 'CALL_CLICK' ? 'Call button clicked' : 'WhatsApp button clicked';
  const { error } = await createClient(configuration.apiKey).emails.send({
    from: configuration.from,
    to: email,
    subject: `New customer interest: ${lead.serviceCategory}`,
    text: [
      'A customer clicked a contact button on One Call Service.',
      `Service: ${lead.serviceCategory}`,
      `Action: ${action}`,
      `Location: ${lead.location || 'Not provided'}`,
      `Date and time: ${new Date(lead.occurredAt).toISOString()}`,
      'This records a button click only; it does not confirm a completed call or conversation.',
    ].join('\n'),
  });
  if (error) throw new Error('Resend email delivery failed');
};

export const isResendApiKeyRenameConfigured = () =>
  Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_API_KEY_ID?.trim());

export const renameConfiguredResendApiKey = async (createClient = (apiKey) => new Resend(apiKey)) => {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const apiKeyId = process.env.RESEND_API_KEY_ID?.trim();
  if (!apiKey || !apiKeyId) {
    throw new Error('Resend API key management configuration is incomplete');
  }

  const resend = createClient(apiKey);
  const { error } = await resend.apiKeys.update(apiKeyId, { name: 'resend main key' });

  if (error) {
    throw new Error('Resend API key rename failed');
  }
};
