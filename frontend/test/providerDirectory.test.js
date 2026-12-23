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
    works: [{ _id: 'work-1', name: 'Tap repair', category: 'Plumber', basePrice: 149, serviceLocation: 'Hanamkonda' }],
    approvalStatus: 'Approved',
    isActive: true,
    isVerified: true,
  },
  {
    _id: 'unverified',
    userId: { name: 'Unverified Provider' },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    works: [{ _id: 'unverified-work', name: 'Pipe repair', basePrice: 200 }],
    approvalStatus: 'Approved',
    isActive: true,
    isVerified: false,
  },
  {
    _id: 'inactive',
    userId: { name: 'Inactive Provider' },
    serviceCategory: 'Cleaner',
    location: 'Kazipet',
    works: [{ _id: 'inactive-work', name: 'Room cleaning', basePrice: 200 }],
    approvalStatus: 'Approved',
    isActive: false,
    isVerified: true,
  },
  {
    _id: 'one-work',
    userId: { name: 'One Work Provider' },
    serviceCategory: 'Electrician',
    location: 'Hyderabad',
    works: [{ _id: 'one-work-service', name: 'Fan repair', category: 'Electrician', basePrice: 299 }],
    approvalStatus: 'Approved',
    isActive: true,
    isVerified: true,
  },
  {
    _id: 'legacy-one-work',
    userId: { name: 'Legacy Provider' },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    works: [{ _id: 'legacy-work', name: 'Drain clearing', category: 'Plumber', basePrice: 349 }],
    approvalStatus: 'Approved',
    isActive: true,
    isVerified: false,
    registrationSource: 'Legacy user registration',
  },
  {
    _id: 'unapproved',
    userId: { name: 'Unapproved Provider' },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    works: [{ _id: 'unapproved-work', name: 'Leak repair', basePrice: 249 }],
    approvalStatus: 'Pending',
    isActive: true,
    isVerified: true,
  },
  {
    _id: 'invalid-price',
    userId: { name: 'Unpriced Provider' },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    works: [{ _id: 'unpriced-work', name: 'Tap repair', basePrice: 0 }],
    approvalStatus: 'Approved',
    isActive: true,
    isVerified: true,
  },
];

test('public provider filters match work name, category, and location', () => {
  assert.deepEqual(filterPublicProviders(providers, {
    search: 'tap repair',
    category: 'plumber',
    location: 'hanamkonda',
  }).map(({ _id }) => _id), ['verified-1']);
  assert.deepEqual(filterPublicProviders(providers, { search: 'fan repair' }).map(({ _id }) => _id), ['one-work']);
  assert.deepEqual(getPublicProviderCategories(providers), ['Electrician', 'Plumber']);
  assert.deepEqual(getPublicProviderLocations(providers), ['Hanamkonda', 'Hyderabad', 'Warangal']);
});

test('one approved active work is sufficient and invalid works are ignored', () => {
  const provider = {
    _id: 'single-valid-work',
    userId: { name: 'Single Work Provider' },
    serviceCategory: 'Plumber',
    approvalStatus: 'Approved',
    isActive: true,
    isVerified: true,
    works: [
      { _id: 'empty-name', name: '  ', basePrice: 100 },
      { _id: 'zero-price', name: 'Tap repair', basePrice: 0 },
      { _id: 'valid-work', name: 'Tap repair', basePrice: 100 },
    ],
  };
  assert.deepEqual(filterPublicProviders([provider]).map(({ _id }) => _id), ['single-valid-work']);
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
