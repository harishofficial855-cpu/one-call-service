import { Resend } from 'resend';

export const sendProviderLeadNotification = async (email, lead, createClient = (apiKey) => new Resend(apiKey)) => {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from) throw new Error('Resend configuration is incomplete');

  const action = lead.action === 'CALL_CLICK' ? 'Call button clicked' : 'WhatsApp button clicked';
  const { error } = await createClient(apiKey).emails.send({
    from,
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
