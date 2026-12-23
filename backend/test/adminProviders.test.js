import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Provider from '../models/Provider.js';
import User from '../models/User.js';
import Service from '../models/Service.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import adminRoutes from '../routes/adminRoutes.js';
import { signJwtToken } from '../utils/jwt.js';

const queryFor = (result, onSelect, onPopulate) => ({
  select(fields) {
    onSelect?.(fields);
    return this;
  },
  populate(path, fields) {
    onPopulate?.(path, fields);
    return this;
  },
  sort() { return this; },
  lean: async () => result,
});

test('admin provider listing returns profile and legacy accounts without exposing private fields', async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalProviderFind = Provider.find;
  const originalUserFind = User.find;
  const originalServiceFind = Service.find;
  const originalVerificationFind = ProviderServiceVerification.find;
  let providerProjection = '';
  let populateProjection = '';
  let userProjection = '';
  const userId = '507f1f77bcf86cd799439011';
  const profile = {
    _id: '507f1f77bcf86cd799439012',
    userId: {
      _id: userId,
      name: 'Profile Provider',
      email: 'profile@example.test',
      phone: '9000000001',
      approvalStatus: 'Approved',
      isActive: true,
      serviceName: 'Electrical Services Service',
      serviceDescription: 'ARMOD Wire Running',
    },
    serviceCategory: 'Electrical Services',
    location: 'Warangal',
    isVerified: false,
    isActive: true,
    createdAt: new Date('2025-01-02T00:00:00.000Z'),
    bankDetails: { accountNumber: 'must-not-be-selected' },
    documents: { aadhar: 'must-not-be-selected' },
  };
  const duplicateProfile = {
    ...profile,
    _id: '507f1f77bcf86cd799439014',
    createdAt: new Date('2024-12-31T00:00:00.000Z'),
  };
  const legacyUser = {
    _id: '507f1f77bcf86cd799439013',
    name: 'Legacy Provider',
    email: 'legacy@example.test',
    phone: '9000000002',
    serviceCategory: 'Water Tank Service',
    serviceLocation: 'Hanamkonda',
    experience: '5 years',
    isActive: false,
    approvalStatus: 'Rejected',
    rejectionReason: 'Original rejection reason',
    createdAt: new Date('2024-12-01T00:00:00.000Z'),
  };
  const profileUser = {
    _id: userId,
    name: 'Profile Provider',
    email: 'profile@example.test',
    phone: '9000000001',
    approvalStatus: 'Approved',
    isActive: true,
    serviceName: 'Electrical Services Service',
    serviceDescription: 'ARMOD Wire Running',
    createdAt: new Date('2025-01-02T00:00:00.000Z'),
  };
  const profileServices = Array.from({ length: 7 }, (_value, index) => ({
    _id: `507f1f77bcf86cd7994390${(20 + index).toString(16).padStart(2, '0')}`,
    name: index === 0 ? 'Electrical Services Service' : `Registered work ${index + 1}`,
    category: index === 0 ? 'Electrical Services' : 'Plumber',
    description: index === 0 ? 'ARMOD Wire Running' : '',
    createdBy: userId,
    image: index === 0
      ? 'provider-service-image'
      : `/api/media/file/507f1f77bcf86cd7994391${(20 + index).toString(16).padStart(2, '0')}`,
    basePrice: index === 0 ? 0 : 100 + index,
    originalPrice: null,
    discountPercent: 0,
    commissionPercent: 10,
    approvalStatus: index === 0 ? 'Pending' : 'Approved',
    moderationStatus: 'Active',
    isActive: index !== 0,
  }));
  const legacyService = {
    _id: '507f1f77bcf86cd799439199',
    name: 'Legacy work',
    category: 'House Cleaning',
    createdBy: legacyUser._id,
    description: 'Existing legacy description',
    experience: '5 years',
    serviceLocation: 'Hanamkonda',
    providerName: 'Legacy Provider',
    image: '/api/media/file/507f1f77bcf86cd799439198',
    basePrice: 250,
    isActive: true,
  };

  process.env.JWT_SECRET = 'admin-provider-list-test-secret';
  Provider.find = () => queryFor(
    [profile, duplicateProfile],
    (fields) => { providerProjection = fields; },
    (path, fields) => {
      assert.equal(path, 'userId');
      populateProjection = fields;
    }
  );
  User.find = (filter) => {
    assert.deepEqual(filter, { role: 'provider' });
    return queryFor([profileUser, legacyUser], (fields) => { userProjection = fields; });
  };
  Service.find = () => queryFor([...profileServices, legacyService], (fields) => {
    assert.match(fields, /name/);
    assert.match(fields, /image/);
    assert.match(fields, /basePrice/);
    assert.match(fields, /approvalStatus/);
  });
  ProviderServiceVerification.find = () => queryFor([], {});

  const app = express();
  app.use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    const url = `http://127.0.0.1:${server.address().port}/api/admin/providers`;
    const noToken = await fetch(url);
    const providerToken = signJwtToken({ id: 'provider-1', role: 'provider' });
    const providerAccess = await fetch(url, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    const adminToken = signJwtToken({ id: 'admin-1', role: 'admin' });
    const adminAccess = await fetch(url, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.equal(noToken.status, 401);
    assert.equal(providerAccess.status, 403);
    assert.equal(adminAccess.status, 200);

    const body = await adminAccess.json();
    assert.equal(body.count, 2);
    assert.equal(body.providers[0].registrationSource, 'Provider profile');
    assert.equal(body.providers[0].userId.name, 'Profile Provider');
    assert.equal(body.providers[1].registrationSource, 'Legacy user registration');
    assert.equal(body.providers[1].userId.name, 'Legacy Provider');
    assert.equal(body.providers[1].serviceCategory, 'House Cleaning');
    assert.equal(body.providers.filter((provider) => provider.userId._id === userId).length, 1);
    assert.equal(body.providers[0]._id, profile._id);
    assert.equal(body.providers[0].providerProfileId, profile._id);
    assert.equal(body.providers[0].userId._id, userId);
    assert.equal(body.providers[0].legacyMappingStatus, 'ambiguous');
    assert.equal(body.providers[0].exactMatches.length, 7);
    assert.deepEqual(body.providers[0].exactMatches.map((service) => service.name), profileServices.map((service) => service.name));
    assert.equal(body.providers[0].exactMatches[0].image, 'provider-service-image');
    assert.equal(body.providers[0].exactMatches[0].basePrice, 0);
    assert.equal(body.providers[0].approvalStatus, 'Approved');
    assert.equal(body.providers[0].isVerified, false);
    assert.equal(body.providers[0].accountIsActive, true);
    assert.equal(body.providers[0].userId.serviceDescription, 'ARMOD Wire Running');
    assert.equal(body.providers[0].manualCandidates.length, 0);
    assert.equal(body.providers[1].isVerified, null);
    assert.equal(body.providers[1]._id, legacyUser._id);
    assert.equal(body.providers[1].isActive, false);
    assert.equal(body.providers[1].approvalStatus, 'Rejected');
    assert.equal(body.providers[1].rejectionReason, 'Original rejection reason');
    assert.equal('bankDetails' in body.providers[0], false);
    assert.equal('documents' in body.providers[0], false);
    assert.doesNotMatch(providerProjection, /bankDetails|documents/);
    assert.match(providerProjection, /isVerified/);
    assert.match(populateProjection, /approvalStatus/);
    assert.match(populateProjection, /serviceDescription/);
    assert.match(populateProjection, /rejectionReason/);
    assert.doesNotMatch(userProjection, /password|googleId/);
    assert.match(userProjection, /approvalStatus/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Provider.find = originalProviderFind;
    User.find = originalUserFind;
    Service.find = originalServiceFind;
    ProviderServiceVerification.find = originalVerificationFind;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
