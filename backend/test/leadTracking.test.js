import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Lead from '../models/Lead.js';
import Service from '../models/Service.js';
import TrackingEvent from '../models/TrackingEvent.js';
import trackingRoutes from '../routes/trackingRoutes.js';

test('provider contact clicks create an idempotent lead snapshot and do not claim a notification was sent', async () => {
  const originalFindOne = Service.findOne;
  const originalLeadCreate = Lead.create;
  const originalTrackingCreate = TrackingEvent.create;
  const previousMetaConfig = {
    token: process.env.META_WHATSAPP_ACCESS_TOKEN,
    phoneId: process.env.META_WHATSAPP_PHONE_NUMBER_ID,
    number: process.env.ADMIN_WHATSAPP_NUMBER,
    template: process.env.META_WHATSAPP_TEMPLATE_NAME,
  };
  delete process.env.META_WHATSAPP_ACCESS_TOKEN;
  delete process.env.META_WHATSAPP_PHONE_NUMBER_ID;
  delete process.env.ADMIN_WHATSAPP_NUMBER;
  delete process.env.META_WHATSAPP_TEMPLATE_NAME;

  const serviceId = '507f1f77bcf86cd799439011';
  const service = {
    _id: serviceId,
    providerName: 'Ramesh',
    category: 'Plumber',
    serviceLocation: 'Warangal',
  };
  const leads = new Map();
  const trackedEvents = [];
  const trackedEventIds = new Set();
  let serviceIsActive = true;
  Service.findOne = (filter) => ({
    select: async () => filter.isActive && serviceIsActive ? service : null,
  });
  Lead.create = async (data) => {
    if (leads.has(data.eventId)) {
      const error = new Error('Duplicate lead');
      error.code = 11000;
      error.keyPattern = { eventId: 1 };
      throw error;
    }
    const lead = { ...data, _id: `lead-${leads.size + 1}`, save: async () => {} };
    leads.set(data.eventId, lead);
    return lead;
  };
  TrackingEvent.create = async (event) => {
    if (trackedEventIds.has(event.eventId)) {
      const error = new Error('Duplicate tracking event');
      error.code = 11000;
      error.keyPattern = { eventId: 1 };
      throw error;
    }
    trackedEventIds.add(event.eventId);
    trackedEvents.push(event);
  };

  const app = express();
  app.use(express.json());
  app.use('/api/tracking', trackingRoutes);
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const url = `http://127.0.0.1:${server.address().port}/api/tracking/events`;
    const body = {
      eventId: '01234567-89ab-4cde-8f01-234567890123',
      eventType: 'provider_click',
      providerId: serviceId,
      action: 'whatsapp',
      pagePath: '/services/507f1f77bcf86cd799439011',
      sessionId: '11111111-2222-4333-8444-555555555555',
      location: 'Hanamkonda',
    };

    const first = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(first.status, 201);
    assert.equal((await first.json()).notificationStatus, 'failed');
    assert.equal(leads.size, 1);
    assert.equal(trackedEvents.length, 1);
    assert.equal(leads.get(body.eventId).serviceCategory, 'Plumber');
    assert.equal(leads.get(body.eventId).providerName, 'Ramesh');
    assert.equal(leads.get(body.eventId).location, 'Hanamkonda');
    assert.equal(leads.get(body.eventId).action, 'WHATSAPP_CLICK');

    const duplicate = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(duplicate.status, 200);
    assert.equal((await duplicate.json()).duplicate, true);
    assert.equal(leads.size, 1);
    assert.equal(trackedEvents.length, 1);

    serviceIsActive = false;
    const inactiveListing = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, eventId: '01234567-89ab-4cde-8f01-234567890124' }),
    });
    assert.equal(inactiveListing.status, 404);
    assert.equal(leads.size, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Service.findOne = originalFindOne;
    Lead.create = originalLeadCreate;
    TrackingEvent.create = originalTrackingCreate;
    if (previousMetaConfig.token === undefined) delete process.env.META_WHATSAPP_ACCESS_TOKEN;
    else process.env.META_WHATSAPP_ACCESS_TOKEN = previousMetaConfig.token;
    if (previousMetaConfig.phoneId === undefined) delete process.env.META_WHATSAPP_PHONE_NUMBER_ID;
    else process.env.META_WHATSAPP_PHONE_NUMBER_ID = previousMetaConfig.phoneId;
    if (previousMetaConfig.number === undefined) delete process.env.ADMIN_WHATSAPP_NUMBER;
    else process.env.ADMIN_WHATSAPP_NUMBER = previousMetaConfig.number;
    if (previousMetaConfig.template === undefined) delete process.env.META_WHATSAPP_TEMPLATE_NAME;
    else process.env.META_WHATSAPP_TEMPLATE_NAME = previousMetaConfig.template;
  }
});

test('lead schema requires a session, provider snapshot and explicit click action', () => {
  const valid = new Lead({
    eventId: '01234567-89ab-4cde-8f01-234567890123',
    serviceId: '507f1f77bcf86cd799439011',
    providerName: 'Ramesh',
    serviceCategory: 'Plumber',
    sessionId: '11111111-2222-4333-8444-555555555555',
    action: 'CALL_CLICK',
    sourcePage: '/services',
  });
  assert.equal(valid.validateSync(), undefined);
  assert.equal(valid.notificationStatus, 'pending');

  const invalid = new Lead({ eventId: 'event' });
  const error = invalid.validateSync();
  assert.ok(error.errors.serviceId);
  assert.ok(error.errors.sessionId);
  assert.ok(error.errors.action);
});
