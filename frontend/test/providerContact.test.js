import test from 'node:test';
import assert from 'node:assert/strict';
import { getProviderContactLinks } from '../src/services/providerContact.js';

test('provider contact links use the separately registered WhatsApp number when provided', () => {
  assert.deepEqual(getProviderContactLinks({
    phoneNumber: '+91 99897 30775',
    whatsappNumber: '+91 98765 43210',
  }), {
    callHref: 'tel:+919989730775',
    whatsappHref: 'https://wa.me/919876543210',
  });
});

test('provider contact links fall back to the registered phone for WhatsApp', () => {
  assert.deepEqual(getProviderContactLinks({
    phoneNumber: '+91 99897 30775',
    whatsappNumber: '',
  }), {
    callHref: 'tel:+919989730775',
    whatsappHref: 'https://wa.me/919989730775',
  });
});

test('provider contact links preserve a registered international number', () => {
  assert.deepEqual(getProviderContactLinks({
    phoneNumber: '+1 (202) 555-0138',
    whatsappNumber: '+1 (202) 555-0140',
  }), {
    callHref: 'tel:+12025550138',
    whatsappHref: 'https://wa.me/12025550140',
  });
});

test('provider contact links are omitted when there is no usable number', () => {
  assert.deepEqual(getProviderContactLinks({
    phoneNumber: '123',
    whatsappNumber: '456',
  }), {
    callHref: '',
    whatsappHref: '',
  });
});
