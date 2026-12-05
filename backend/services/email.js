import { Resend } from 'resend';

const getResendConfiguration = () => {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();

  if (!apiKey || !from) {
    return null;
  }

  return { apiKey, from };
};

export const isEmailConfigured = () => Boolean(getResendConfiguration());

export const sendAdminPasswordResetCode = async (email, code, createClient = (apiKey) => new Resend(apiKey)) => {
  const configuration = getResendConfiguration();
  if (!configuration) {
    throw new Error('Resend configuration is incomplete');
  }

  const resend = createClient(configuration.apiKey);
  const { error } = await resend.emails.send({
    from: configuration.from,
    to: email,
    subject: 'One Call Service admin password reset',
    text: `Your admin password reset code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`,
    html: `<p>Your admin password reset code is <strong>${code}</strong>. It expires in 10 minutes. If you did not request this, ignore this email.</p>`,
  });

  if (error) {
    throw new Error('Resend email delivery failed');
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
