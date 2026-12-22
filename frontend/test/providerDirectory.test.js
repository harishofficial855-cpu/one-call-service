import test from 'node:test';
import assert from 'node:assert/strict';
import { getProviderContactLinks } from '../src/services/providerContact.js';
import {
  filterPublicProviders,
  getPublicProviderCategories,
  getPublicProviderLocations,
} from '../src/services/providerDirectory.js';

const providers = [
  {
    _id: 'verified-1',
    userId: { name: 'Ravi Provider', phone: '+919876543210' },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    serviceLocations: ['Hanamkonda'],
    isActive: true,
    isVerified: true,
  },
  {
    _id: 'unverified',
    userId: { name: 'Pending Provider' },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    isActive: true,
    isVerified: false,
  },
  {
    _id: 'inactive',
    userId: { name: 'Inactive Provider' },
    serviceCategory: 'Cleaner',
    location: 'Kazipet',
    isActive: false,
    isVerified: true,
  },
];

test('public provider filtering only returns verified active records matching filters', () => {
  assert.deepEqual(filterPublicProviders(providers, {
    search: 'ravi',
    category: 'plumber',
    location: 'hanamkonda',
  }).map(({ _id }) => _id), ['verified-1']);
  assert.deepEqual(filterPublicProviders(providers, { search: 'pending' }), []);
  assert.deepEqual(getPublicProviderCategories(providers), ['Cleaner', 'Plumber']);
  assert.deepEqual(getPublicProviderLocations(providers), ['Hanamkonda', 'Kazipet', 'Warangal']);
});

test('approved active legacy provider records remain visible', () => {
  const legacyProviders = Array.from({ length: 25 }, (_, index) => ({
    _id: `legacy-${index + 1}`,
    userId: { name: `Legacy Provider ${index + 1}`, phone: `900000000${index}` },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    isActive: true,
    approvalStatus: 'Approved',
    registrationSource: 'Legacy user registration',
  }));

  assert.equal(filterPublicProviders(legacyProviders).length, 25);
});

test('provider contact links use the actual phone number for calls and WhatsApp', () => {
  assert.deepEqual(getProviderContactLinks({
    phoneNumber: '+919876543210',
    whatsappNumber: '+919876543210',
  }), {
    callHref: 'tel:+919876543210',
    whatsappHref: 'https://wa.me/919876543210',
  });
});
