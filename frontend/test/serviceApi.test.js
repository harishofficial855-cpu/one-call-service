import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeServicesResponse } from '../src/services/serviceApi.js';

test('normalizes valid production service responses', () => {
  const normalized = normalizeServicesResponse({
    success: true,
    count: 2,
    services: [
      {
        _id: 'service-1',
        name: 'Haircut',
        category: 'Haircut',
        basePrice: '499',
        rating: '4.5',
        reviewCount: '3',
        image: '',
      },
      {
        _id: 'service-2',
        name: 'Plumber',
        category: 'Plumber',
        basePrice: null,
        rating: null,
        reviewCount: null,
      },
    ],
  });

  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].basePrice, 499);
  assert.equal(normalized[0].rating, 4.5);
  assert.equal(normalized[0].reviewCount, 3);
  assert.equal(normalized[1].basePrice, 0);
  assert.equal(normalized[1].rating, 0);
  assert.equal(normalized[1].reviewCount, 0);
  assert.equal(normalized[1].category, 'Plumber');
});

test('filters malformed service entries and accepts missing optional fields', () => {
  const normalized = normalizeServicesResponse({
    services: [
      null,
      { category: 'Plumber' },
      { _id: 'service-1', name: 'Electrician', image: null, description: null },
    ],
  });

  assert.equal(normalized.length, 1);
  assert.equal(normalized[0]._id, 'service-1');
  assert.equal(normalized[0].category, 'Other');
  assert.equal(normalized[0].description, '');
  assert.equal(normalized[0].image, '');
});

test('returns no services for an unexpected response shape', () => {
  assert.deepEqual(normalizeServicesResponse({ success: true, providers: [] }), []);
  assert.deepEqual(normalizeServicesResponse(null), []);
});
