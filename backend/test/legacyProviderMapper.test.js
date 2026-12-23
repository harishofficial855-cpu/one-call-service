import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditLegacyProviderMappings,
  findLegacyService,
  mapLegacyProvider,
} from '../services/legacyProviderMapper.js';

test('legacy mapper prefers exact createdBy and preserves the user id', () => {
  const user = { _id: 'user-1', name: 'Exact Provider', phone: '99999', isActive: true };
  const services = [
    { _id: 'service-2', createdBy: 'user-1', category: 'Plumber', createdAt: '2026-01-02' },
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

test('legacy mapper rejects multiple exact-ID service matches as ambiguous', () => {
  const user = { _id: 'user-1', name: 'Exact Provider', phone: '900010', isActive: true };
  const services = [
    { _id: 'service-b', createdBy: 'user-1', category: 'Electrician', createdAt: '2026-01-01' },
    { _id: 'service-a', createdBy: 'user-1', category: 'Plumber', createdAt: '2026-02-01' },
  ];
  assert.equal(findLegacyService(user, services), null);
  const audit = auditLegacyProviderMappings([user], services);
  assert.equal(audit.ambiguousExactIdMatches.length, 1);
  assert.equal(audit.exactIdMatches.length, 0);
});

test('legacy mapper does not use provider-name matching', () => {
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

test('legacy audit separates exact, unmatched and ambiguous exact-ID provider mappings', () => {
  const users = [
    { _id: 'exact', name: 'Exact User', phone: '900010' },
    { _id: 'phone', name: 'Phone User', phone: '900020' },
    { _id: 'duplicate-a', name: 'Shared Name', phone: '900030' },
    { _id: 'duplicate-b', name: 'Shared Name', phone: '900040' },
    { _id: 'unmatched', name: 'No Match', phone: '900050' },
  ];
  const services = [
    { _id: 'exact-service', createdBy: 'exact', phone: '900010', providerName: 'Wrong Name' },
    { _id: 'phone-service', phone: '900020', providerName: 'Phone User' },
  ];

  const audit = auditLegacyProviderMappings(users, services);
  assert.equal(audit.exactIdMatches.length, 1);
  assert.equal(audit.ambiguousExactIdMatches.length, 0);
  assert.equal(audit.unmatched.length, 4);
  assert.deepEqual(audit.unmatched.map((record) => record.userId).sort(), ['duplicate-a', 'duplicate-b', 'phone', 'unmatched']);
});

test('legacy audit never uses duplicate phones for service mapping', () => {
  const users = [
    { _id: 'a', name: 'Duplicate A', phone: '9988776655' },
    { _id: 'b', name: 'Duplicate B', phone: '+91 99887-76655' },
  ];
  const services = [
    { _id: 'service-a', phone: '9988776655', providerName: 'Duplicate A' },
    { _id: 'service-b', phone: '9988776655', providerName: 'Duplicate B' },
  ];
  const audit = auditLegacyProviderMappings(users, services);
  assert.equal(audit.ambiguousExactIdMatches.length, 0);
  assert.equal(audit.unmatched.length, 2);
});

test('Rj cannot inherit its top-level legacy service fields', () => {
  const user = {
    _id: '6ab8dd3099cf7e56efd0c357',
    name: 'Rj',
    phone: '9912321509',
    serviceCategory: 'Water Tank Service',
    serviceName: 'house clean ,water tank',
    experience: '4',
    serviceLocation: 'hanamkonda',
    serviceDescription: 'rj house cleaning & water tank cleaing prices based on service',
  };
  const mapped = mapLegacyProvider(user, [], [user]);
  assert.equal(mapped.serviceCategory, '');
  assert.equal(mapped.experience, '');
  assert.equal(mapped.description, '');
  assert.equal(mapped.location, '');
  assert.equal(mapped.availableTime, '');
  assert.equal(mapped.isVerified, false);
});

test('duplicate Ravi records remain unresolved without exact createdBy matches', () => {
  const raviUsers = [
    { _id: 'ravi-1', name: 'Ravi', phone: '9989284094' },
    { _id: 'ravi-2', name: 'ravi', phone: '9989284094' },
  ];
  const sharedPhoneService = {
    _id: 'painting-service',
    phone: '9989284094',
    providerName: 'ravi',
    category: 'Painting Service',
  };
  for (const user of raviUsers) {
    const mapped = mapLegacyProvider(user, [sharedPhoneService]);
    assert.equal(mapped.serviceCategory, '');
    assert.equal(mapped.experience, '');
    assert.equal(mapped.description, '');
    assert.equal(mapped.location, '');
    assert.equal(mapped.isVerified, false);
  }
});

test('b.shiva can map only its exact createdBy service', () => {
  const user = { _id: '6b155d42d14c12a539ab0563', name: 'b.shiva', phone: '99632 23623' };
  const exact = { _id: '6b155d43d14c12a539ab0565', createdBy: user._id, category: 'Chef', experience: '15', description: 'Chef service', serviceLocation: 'hanamkonda' };
  const other = { _id: 'other', createdBy: 'other-user', category: 'Painting Service' };
  const mapped = mapLegacyProvider(user, [exact, other]);
  assert.equal(mapped.serviceCategory, 'Chef');
  assert.equal(mapped.experience, '15');
  assert.equal(mapped.description, 'Chef service');
  assert.equal(mapped.location, 'hanamkonda');
  assert.equal(mapped.isVerified, false);
});

test('Golanakonda harish cannot inherit b.shiva service through shared phone', () => {
  const user = { _id: '6b1537745c616f2dd277e38d', name: 'Golanakonda harish', phone: '99632 23623' };
  const bShivaService = { _id: 'chef-service', createdBy: '6b155d42d14c12a539ab0563', phone: '99632 23623', providerName: 'b.shiva', category: 'Chef' };
  const mapped = mapLegacyProvider(user, [bShivaService]);
  assert.equal(mapped.serviceCategory, '');
  assert.equal(mapped.experience, '');
  assert.equal(mapped.description, '');
  assert.equal(mapped.location, '');
  assert.equal(mapped.isVerified, false);
});

test('Harish Official remains without linked service details', () => {
  const user = { _id: '6ab8d48b1d11e5e38537fd34', name: 'Harish Official', phone: '+919989730775' };
  const mapped = mapLegacyProvider(user, []);
  assert.equal(mapped.serviceCategory, '');
  assert.equal(mapped.experience, '');
  assert.equal(mapped.description, '');
  assert.equal(mapped.location, '');
  assert.equal(mapped.availableTime, '');
  assert.equal(mapped.isVerified, false);
});

test('legacy provider maps an existing supported account category without service records', () => {
  const mapped = mapLegacyProvider({
    _id: 'provider-with-category',
    name: 'Category Provider',
    serviceCategory: 'House Cleaning',
  }, []);

  assert.equal(mapped.serviceCategory, 'House Cleaning');
});

test('legacy provider maps an admin-assigned category while rejecting unassigned unsupported values', () => {
  const assigned = mapLegacyProvider({
    _id: 'admin-assigned-provider',
    name: 'Assigned Provider',
    serviceCategory: 'Custom Approved Category',
    serviceCategoryAdminAssigned: true,
  }, []);
  const unassigned = mapLegacyProvider({
    _id: 'unassigned-provider',
    name: 'Unassigned Provider',
    serviceCategory: 'Unsupported Legacy Category',
  }, []);

  assert.equal(assigned.serviceCategory, 'Custom Approved Category');
  assert.equal(unassigned.serviceCategory, '');
});
