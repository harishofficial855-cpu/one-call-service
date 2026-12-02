import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isWhatsAppNotificationConfigured,
  sendAdminLeadNotification,
} from '../services/leadNotifications.js';
import { sendProviderLeadNotification } from '../services/providerLeadEmail.js';
import { generateLeadSummary } from '../services/leadAi.js';

const preserveEnvironment = (names) => Object.fromEntries(names.map((name) => [name, process.env[name]]));
const restoreEnvironment = (values) => {
  Object.entries(values).forEach(([name, value]) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  });
};

test('Meta lead notifications use a configured approved template and the official Cloud API', async () => {
  const keys = [
    'META_WHATSAPP_ACCESS_TOKEN',
    'META_WHATSAPP_PHONE_NUMBER_ID',
    'ADMIN_WHATSAPP_NUMBER',
    'META_WHATSAPP_TEMPLATE_NAME',
    'META_WHATSAPP_TEMPLATE_LANGUAGE',
    'META_WHATSAPP_GRAPH_VERSION',
  ];
  const previous = preserveEnvironment(keys);
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, {
    META_WHATSAPP_ACCESS_TOKEN: 'test-token',
    META_WHATSAPP_PHONE_NUMBER_ID: '123456789',
    ADMIN_WHATSAPP_NUMBER: '+919000000000',
    META_WHATSAPP_TEMPLATE_NAME: 'one_call_new_lead',
    META_WHATSAPP_TEMPLATE_LANGUAGE: 'en_US',
    META_WHATSAPP_GRAPH_VERSION: 'v21.0',
  });
  let requestUrl = '';
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return { ok: true, json: async () => ({ messages: [{ id: 'wamid.test' }] }) };
  };
  try {
    assert.equal(isWhatsAppNotificationConfigured(), true);
    await sendAdminLeadNotification({
      serviceCategory: 'Plumber',
      providerName: 'Ramesh',
      location: 'Warangal',
      action: 'CALL_CLICK',
      occurredAt: new Date('2026-12-02T05:00:00.000Z'),
    });
    assert.equal(requestUrl, 'https://graph.facebook.com/v21.0/123456789/messages');
    assert.equal(requestOptions.headers.Authorization, 'Bearer test-token');
    const body = JSON.parse(requestOptions.body);
    assert.equal(body.type, 'template');
    assert.equal(body.to, '919000000000');
    assert.equal(body.template.name, 'one_call_new_lead');
    assert.deepEqual(body.template.components[0].parameters.map((item) => item.text), [
      'Plumber',
      'Ramesh',
      'Warangal',
      'Call Button Clicked',
      '02/12/2026',
      '10:30 am',
      'call',
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    restoreEnvironment(previous);
  }
});

test('AI lead summary sends only aggregated event metrics and surfaces provider failures', async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousModel = process.env.OPENAI_MODEL;
  const originalFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = 'test-ai-key';
  process.env.OPENAI_MODEL = 'gpt-test';
  let requestBody;
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'Plumber interest increased in Warangal.' } }] }),
    };
  };
  try {
    const summary = await generateLeadSummary([
      { _id: { date: '2026-12-02', serviceCategory: 'Plumber' }, count: 4 },
    ], 4);
    assert.equal(summary, 'Plumber interest increased in Warangal.');
    assert.match(requestBody.messages[0].content, /Do not infer identity/);
    assert.deepEqual(JSON.parse(requestBody.messages[1].content), {
      eventCount: 4,
      groupedEvents: [{ _id: { date: '2026-12-02', serviceCategory: 'Plumber' }, count: 4 }],
    });

    test('provider email notifications are restricted to the configured provider address and record click-only facts', async () => {
      const previous = preserveEnvironment(['RESEND_API_KEY', 'RESEND_FROM_EMAIL']);
      process.env.RESEND_API_KEY = 'test-resend-key';
      process.env.RESEND_FROM_EMAIL = 'notifications@example.test';
      let email;
      try {
        await sendProviderLeadNotification('provider@example.test', {
          serviceCategory: 'Plumber',
          location: 'Warangal',
          action: 'WHATSAPP_CLICK',
          occurredAt: new Date('2026-12-02T05:00:00.000Z'),
        }, () => ({
          emails: {
            send: async (message) => { email = message; return { error: null }; },
          },
        }));
        assert.equal(email.to, 'provider@example.test');
        assert.match(email.text, /WhatsApp button clicked/);
        assert.match(email.text, /does not confirm a completed call or conversation/);
        assert.doesNotMatch(email.text, /customer.*(?:name|phone|identity)/i);
      } finally {
        restoreEnvironment(previous);
      }
    });

    globalThis.fetch = async () => ({ ok: false, status: 429 });
    await assert.rejects(generateLeadSummary([], 0), { statusCode: 502 });
  } finally {
    globalThis.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    if (previousModel === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = previousModel;
  }
});
