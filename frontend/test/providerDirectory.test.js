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
    works: Array.from({ length: 7 }, (_, index) => ({ _id: `work-${index}` })),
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
    works: Array.from({ length: 7 }, (_, index) => ({ _id: `unverified-work-${index}` })),
  },
  {
    _id: 'inactive',
    userId: { name: 'Inactive Provider' },
    serviceCategory: 'Cleaner',
    location: 'Kazipet',
    isActive: false,
    isVerified: true,
    works: Array.from({ length: 7 }, (_, index) => ({ _id: `inactive-work-${index}` })),
  },
  {
    _id: 'incomplete-catalog',
    userId: { name: 'Incomplete Provider' },
    serviceCategory: 'Electrician',
    location: 'Hyderabad',
    isActive: true,
    isVerified: true,
    works: Array.from({ length: 6 }, (_, index) => ({ _id: `incomplete-work-${index}` })),
  },
];

test('public provider filtering only returns verified active records matching filters', () => {
  assert.deepEqual(filterPublicProviders(providers, {
    search: 'ravi',
    category: 'plumber',
    location: 'hanamkonda',
  }).map(({ _id }) => _id), ['verified-1']);
  assert.deepEqual(filterPublicProviders(providers, { search: 'pending' }), []);
  assert.deepEqual(filterPublicProviders(providers).map(({ _id }) => _id), ['verified-1']);
  assert.deepEqual(getPublicProviderCategories(providers), ['Plumber']);
  assert.deepEqual(getPublicProviderLocations(providers), ['Hanamkonda', 'Warangal']);
});

test('approved active legacy providers remain visible only with complete work catalogs', () => {
  const legacyProviders = Array.from({ length: 25 }, (_, index) => ({
    _id: `legacy-${index + 1}`,
    userId: { name: `Legacy Provider ${index + 1}`, phone: `900000000${index}` },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    works: Array.from({ length: 7 }, (_, workIndex) => ({ _id: `legacy-${index + 1}-work-${workIndex + 1}` })),
    isActive: true,
    approvalStatus: 'Approved',
    registrationSource: 'Legacy user registration',
  }));
  legacyProviders.push({
    _id: 'legacy-incomplete',
    userId: { name: 'Incomplete Legacy Provider' },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    works: Array.from({ length: 6 }, (_, index) => ({ _id: `incomplete-work-${index + 1}` })),
    isActive: true,
    approvalStatus: 'Approved',
    registrationSource: 'Legacy user registration',
  });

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
