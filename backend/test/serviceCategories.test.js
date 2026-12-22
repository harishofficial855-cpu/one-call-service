import test from 'node:test';
import assert from 'node:assert/strict';
import Service, { SERVICE_CATEGORIES } from '../models/Service.js';
import Provider, { PROVIDER_SERVICE_CATEGORIES } from '../models/Provider.js';

test('Home Construction is accepted as a service category', () => {
  assert.ok(SERVICE_CATEGORIES.includes('Home Construction'));
  assert.equal(
    new Service({ name: 'Home Construction', category: 'Home Construction', basePrice: 0 }).validateSync(),
    undefined
  );
  assert.equal(
    new Service({ name: 'Custom service', category: 'Custom category', basePrice: 0 }).validateSync(),
    undefined
  );
});

test('Home Construction is accepted on provider profile creation and updates', () => {
  assert.ok(PROVIDER_SERVICE_CATEGORIES.includes('Home Construction'));
  assert.equal(
    new Provider({
      userId: '507f1f77bcf86cd799439011',
      serviceCategory: 'Home Construction',
      location: 'Test location',
    }).validateSync(),
    undefined
  );
  assert.equal(
    new Provider({
      userId: '507f1f77bcf86cd799439011',
      serviceCategory: 'Custom category',
      location: 'Test location',
    }).validateSync(),
    undefined
  );
});
