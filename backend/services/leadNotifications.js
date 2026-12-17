const graphVersion = () => process.env.META_WHATSAPP_GRAPH_VERSION?.trim() || 'v21.0';

export const isWhatsAppNotificationConfigured = () => Boolean(
  process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() &&
  process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim() &&
  process.env.ADMIN_WHATSAPP_NUMBER?.trim() &&
  process.env.META_WHATSAPP_TEMPLATE_NAME?.trim()
);

export const sendAdminLeadNotification = async (lead) => {
  if (!isWhatsAppNotificationConfigured()) {
    throw new Error('Meta WhatsApp notifications are not configured');
  }

  const actionLabel = lead.action === 'CALL_CLICK' ? 'Call Button Clicked' : 'WhatsApp Button Clicked';
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: process.env.LEAD_NOTIFICATION_TIME_ZONE || 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(lead.occurredAt);
  const time = new Intl.DateTimeFormat('en-IN', {
    timeZone: process.env.LEAD_NOTIFICATION_TIME_ZONE || 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(lead.occurredAt);
  const recipient = process.env.ADMIN_WHATSAPP_NUMBER.replace(/\D/g, '');
  if (recipient.length < 10 || recipient.length > 15) {
    throw new Error('Configured admin WhatsApp number is invalid');
  }

  const url = `https://graph.facebook.com/${graphVersion()}/${encodeURIComponent(process.env.META_WHATSAPP_PHONE_NUMBER_ID.trim())}/messages`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.META_WHATSAPP_ACCESS_TOKEN.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipient,
      type: 'template',
      template: {
        name: process.env.META_WHATSAPP_TEMPLATE_NAME.trim(),
        language: { code: process.env.META_WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en_US' },
        components: [{
          type: 'body',
          parameters: [
            lead.serviceCategory,
            lead.providerName,
            lead.location || 'Not provided',
            actionLabel,
            date,
            time,
            lead.action === 'CALL_CLICK' ? 'call' : 'WhatsApp',
          ].map((text) => ({ type: 'text', text: String(text).slice(0, 200) })),
        }],
      },
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    const error = new Error(`Meta WhatsApp API returned HTTP ${response.status}`);
    error.code = 'META_WHATSAPP_REQUEST_FAILED';
    throw error;
  }

  return response.json();
};
