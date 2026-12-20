import test from 'node:test';
import assert from 'node:assert/strict';
import { filterShowcaseServices } from '../src/services/categoryLandingData.js';

const services = [
  { _id: 'boys-cut', gender: 'boys', serviceCategory: 'Hair' },
  { _id: 'girls-cut', gender: 'girls', serviceCategory: 'Hair' },
  { _id: 'unisex', gender: 'all', serviceCategory: 'Skin' },
];

test('boys and girls sections do not include each other’s services', () => {
  assert.deepEqual(
    filterShowcaseServices(services, 'boys').map((service) => service._id),
    ['boys-cut', 'unisex']
  );
  assert.deepEqual(
    filterShowcaseServices(services, 'girls').map((service) => service._id),
    ['girls-cut', 'unisex']
  );
});

test('all services includes both sections and filters by selected service category', () => {
  assert.deepEqual(
    filterShowcaseServices(services, '', 'Hair').map((service) => service._id),
    ['boys-cut', 'girls-cut']
  );
  assert.equal(filterShowcaseServices(services).length, 3);
});
