import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findLegacyService,
  mapLegacyProvider,
  normalizeMatchValue,
} from '../services/legacyProviderMapper.js';

test('legacy mapper prefers exact createdBy and preserves the user id', () => {
  const user = { _id: 'user-1', name: 'Exact Provider', phone: '99999', isActive: true };
  const services = [
    { _id: 'service-2', createdBy: 'user-1', category: 'Plumber', createdAt: '2026-01-02' },
    { _id: 'service-1', createdBy: 'user-1', category: 'Electrician', createdAt: '2026-01-01' },
  ];
  const mapped = mapLegacyProvider(user, services, [user]);
  assert.equal(String(mapped._id), 'user-1');
  assert.equal(mapped.serviceCategory, 'Plumber');
  assert.equal(mapped.userId.phone, '99999');
});

test('legacy mapper rejects duplicate phone fallback matches', () => {
  const user = { _id: 'user-1', name: 'Provider A', phone: '99887 76655', isActive: true };
  const providerUsers = [
    user,
    { _id: 'user-2', name: 'Provider B', phone: '+91 9988776655', isActive: true },
  ];
  const services = [
    { _id: 'service-1', phone: '99887 76655', category: 'Plumber' },
  ];
  assert.equal(findLegacyService(user, services, providerUsers), null);
});

test('legacy mapper rejects duplicate name fallback matches', () => {
  const user = { _id: 'user-1', name: 'Ravi', phone: '900001', isActive: true };
  const providerUsers = [
    user,
    { _id: 'user-2', name: 'Ravi', phone: '900002', isActive: true },
  ];
  const services = [
    { _id: 'service-1', providerName: 'Ravi', category: 'Painting Service' },
  ];
  assert.equal(findLegacyService(user, services, providerUsers), null);
});

test('legacy mapper rejects ambiguous phone and name service matches', () => {
  const user = { _id: 'user-1', name: 'Unique Provider', phone: '900003', isActive: true };
  const providerUsers = [user];
  const ambiguousPhone = [
    { _id: 'service-1', phone: '900003', category: 'Plumber' },
    { _id: 'service-2', phone: '900003', category: 'Electrician' },
  ];
  const ambiguousName = [
    { _id: 'service-1', providerName: 'Unique Provider', category: 'Plumber' },
    { _id: 'service-2', providerName: 'Unique Provider', category: 'Electrician' },
  ];
  assert.equal(findLegacyService(user, ambiguousPhone, providerUsers), null);
  assert.equal(findLegacyService(user, ambiguousName, providerUsers), null);
});

test('legacy mapper leaves missing Harish Official details empty', () => {
  const user = {
    _id: 'harish-id',
    name: 'Harish Official',
    phone: '+919989730775',
    isActive: true,
  };
  const mapped = mapLegacyProvider(user, [], [user]);
  assert.equal(mapped._id, 'harish-id');
  assert.equal(mapped.serviceCategory, '');
  assert.equal(mapped.experience, '');
  assert.equal(mapped.description, '');
  assert.equal(mapped.location, '');
  assert.equal(mapped.availableTime, '');
});

test('phone normalization is deterministic for legacy identifiers', () => {
  assert.equal(normalizeMatchValue('+91 99887-76655'), '9988776655');
});
