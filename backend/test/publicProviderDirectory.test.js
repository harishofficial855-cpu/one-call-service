import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Provider from '../models/Provider.js';
import User from '../models/User.js';
import Service from '../models/Service.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import Review from '../models/Review.js';
import providerRoutes from '../routes/providerRoutes.js';

const queryFor = (result, observe) => ({
  select(fields) {
    if (observe) observe.select = fields;
    return this;
  },
  populate(path, fields) {
    if (observe) {
      observe.populate = path;
      observe.populateFields = fields;
    }
    return this;
  },
  sort() { return this; },
  lean: async () => result,
});

test('public provider directory includes approved legacy users and excludes pending or rejected users', async () => {
  const originalProviderFind = Provider.find;
  const originalUserFind = User.find;
  const originalServiceFind = Service.find;
  const originalVerificationFind = ProviderServiceVerification.find;
  const originalAggregate = Review.aggregate;
  const legacyApproved = {
    _id: '507f1f77bcf86cd799439021',
    name: 'Original Provider',
    phone: '9988776655',
    role: 'provider',
    isActive: true,
    approvalStatus: 'Approved',
    serviceCategory: 'House Cleaning',
    serviceLocation: 'Warangal',
    serviceDescription: 'Untrusted top-level service description',
    createdAt: new Date('2026-01-01'),
  };
  const legacyMissingApproval = {
    _id: '507f1f77bcf86cd799439022',
    name: 'Legacy Provider',
    phone: '9988776654',
    role: 'provider',
    isActive: true,
    address: { area: 'Existing Address Area', city: 'Existing City' },
    createdAt: new Date('2026-01-02'),
  };
  const pending = {
    _id: '507f1f77bcf86cd799439023',
    name: 'Pending Provider',
    role: 'provider',
    isActive: true,
    approvalStatus: 'Pending',
  };
  const rejected = {
    _id: '507f1f77bcf86cd799439024',
    name: 'Rejected Provider',
    role: 'provider',
    isActive: true,
    approvalStatus: 'Rejected',
  };
  const unverifiedProfileUser = {
    _id: '507f1f77bcf86cd799439025',
    name: 'Unverified Profile User',
    phone: '9988776653',
    role: 'provider',
    isActive: true,
    approvalStatus: 'Approved',
  };
  const unverifiedProfile = {
    _id: '507f1f77bcf86cd799439026',
    userId: unverifiedProfileUser,
    isActive: true,
    isVerified: false,
  };

  const serviceFilterObservation = {};
  Provider.find = () => queryFor([unverifiedProfile], {});
  User.find = (filter) => {
    assert.deepEqual(filter, {
      role: 'provider',
      isActive: true,
      approvalStatus: 'Approved',
    });
    return queryFor([legacyApproved, legacyMissingApproval, pending, rejected, unverifiedProfileUser], {});
  };
  Service.find = (filter) => {
    serviceFilterObservation.filter = filter;
    return queryFor([
      {
        _id: '507f1f77bcf86cd799439031',
        name: 'Fan repair',
        createdBy: legacyApproved._id,
        category: 'Electrical Services',
        description: 'Existing service description',
        basePrice: 450,
        isActive: true,
        experience: '6 years',
        serviceLocation: 'Warangal',
        providerName: 'Original Provider',
      },
      {
        _id: '507f1f77bcf86cd799439032',
        name: 'Wrong-owner service',
        createdBy: '507f1f77bcf86cd799439099',
        category: 'Electrical Services',
        basePrice: 500,
        isActive: true,
        providerName: 'Original Provider',
        phone: legacyApproved.phone,
      },
      {
        _id: '507f1f77bcf86cd799439033',
        name: 'Unverified profile work',
        createdBy: unverifiedProfileUser._id,
        category: 'Plumber',
        basePrice: 300,
        isActive: true,
      },
    ], {});
  };
  ProviderServiceVerification.find = () => queryFor([], {});
  Review.aggregate = async () => [];

  const app = express();
  app.use('/api/providers', providerRoutes);
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/providers`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.count, 1);
    assert.deepEqual(body.providers.map((provider) => provider.userId.name), [
      'Original Provider',
    ]);
    assert.equal(body.providers.every((provider) => provider.isActive === true), true);
    assert.equal(body.providers.every((provider) => provider.isVerified === false), true);
    const legacy = body.providers[0];
    assert.equal(legacy._id, legacyApproved._id);
    assert.equal(legacy.serviceCategory, 'Electrical Services');
    assert.equal(legacy.description, 'Existing service description');
    assert.equal(legacy.location, 'Warangal');
    assert.equal(legacy.works.length, 1);
    assert.equal(legacy.works[0]._id, '507f1f77bcf86cd799439031');
    assert.equal(legacy.works[0].basePrice, 450);
    assert.equal(serviceFilterObservation.filter.createdBy.$in.includes(legacyApproved._id), true);
    assert.equal(serviceFilterObservation.filter.createdBy.$in.includes(unverifiedProfileUser._id), false);
    assert.deepEqual(serviceFilterObservation.filter.basePrice, { $gt: 0 });
    assert.equal(serviceFilterObservation.filter.isActive, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Provider.find = originalProviderFind;
    User.find = originalUserFind;
    Service.find = originalServiceFind;
    ProviderServiceVerification.find = originalVerificationFind;
    Review.aggregate = originalAggregate;
  }
});

test('public provider directory is verified-active only and excludes private fields', async () => {
  const originalFind = Provider.find;
  const originalFindOne = Provider.findOne;
  const originalUserFind = User.find;
  const originalServiceFind = Service.find;
  const originalVerificationFind = ProviderServiceVerification.find;
  const originalAggregate = Review.aggregate;
  const id = '507f1f77bcf86cd799439011';
  const profile = {
    _id: id,
    userId: {
      _id: '507f1f77bcf86cd799439012',
      name: 'Public Provider',
      phone: '+919876543210',
      email: 'private@example.test',
      password: 'must-not-be-returned',
      approvalStatus: 'Approved',
      isActive: true,
    },
    serviceCategory: 'Plumber',
    location: 'Warangal',
    serviceLocations: ['Hanamkonda'],
    experience: '5 years',
    isActive: true,
    isVerified: true,
    bankDetails: { accountNumber: 'must-not-be-returned' },
    documents: { aadhar: 'must-not-be-returned' },
  };
  const listObservation = {};
  const detailObservation = {};
  let listFilter;
  let detailFilter;

  Provider.find = (filter) => {
    listFilter = filter;
    return queryFor([profile], listObservation);
  };
  Provider.findOne = (filter) => {
    detailFilter = filter;
    return queryFor(profile, detailObservation);
  };
  User.find = () => queryFor([], {});
  Service.find = () => queryFor([{
    _id: '507f1f77bcf86cd799439013',
    name: 'Tap repair',
    category: 'Plumber',
    basePrice: 249,
    createdBy: profile.userId._id,
    isActive: true,
  }], {});
  ProviderServiceVerification.find = () => queryFor([], {});
  Review.aggregate = async () => [{ _id: id, rating: 4.5, reviewCount: 2 }];

  const app = express();
  app.use('/api/providers', providerRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    const baseUrl = `http://127.0.0.1:${server.address().port}/api/providers`;
    const listResponse = await fetch(baseUrl);
    assert.equal(listResponse.status, 200);
    const listBody = await listResponse.json();
    assert.equal(listBody.count, 1);
    assert.equal(listBody.providers[0].userId.name, 'Public Provider');
    assert.equal(listBody.providers[0].works.length, 1);
    assert.equal(listBody.providers[0].works[0].basePrice, 249);
    assert.equal(listBody.providers[0].userId.phone, '+919876543210');
    assert.equal(listBody.providers[0].rating, 4.5);
    assert.equal('email' in listBody.providers[0].userId, false);
    assert.equal('password' in listBody.providers[0].userId, false);
    assert.equal('bankDetails' in listBody.providers[0], false);
    assert.equal('documents' in listBody.providers[0], false);
    assert.equal(listFilter, undefined);
    assert.doesNotMatch(listObservation.select, /bankDetails|documents/);
    assert.equal(listObservation.populate, 'userId');
    assert.equal(listObservation.populateFields, 'name phone approvalStatus isActive');

    const detailResponse = await fetch(`${baseUrl}/${id}`);
    assert.equal(detailResponse.status, 200);
    const detailBody = await detailResponse.json();
    assert.equal(detailBody.provider.userId.name, 'Public Provider');
    assert.equal('bankDetails' in detailBody.provider, false);
    assert.equal('documents' in detailBody.provider, false);
    assert.deepEqual(detailFilter, { _id: id, isActive: true, isVerified: true });
    assert.doesNotMatch(detailObservation.select, /bankDetails|documents/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Provider.find = originalFind;
    Provider.findOne = originalFindOne;
    User.find = originalUserFind;
    Service.find = originalServiceFind;
    ProviderServiceVerification.find = originalVerificationFind;
    Review.aggregate = originalAggregate;
  }
});

test('approved verification publishes its selected pending service without approving the provider account', async () => {
  const originalProviderFind = Provider.find;
  const originalUserFind = User.find;
  const originalServiceFind = Service.find;
  const originalVerificationFind = ProviderServiceVerification.find;
  const originalAggregate = Review.aggregate;
  const providerUserId = '507f1f77bcf86cd799439041';
  const providerProfileId = '507f1f77bcf86cd799439042';
  const serviceId = '507f1f77bcf86cd799439043';
  const provider = {
    _id: providerProfileId,
    userId: {
      _id: providerUserId,
      name: 'Approved provider',
      phone: '9988776655',
      approvalStatus: 'Approved',
      isActive: true,
    },
    serviceCategory: 'Electrical Services',
    location: 'Warangal',
    isActive: true,
    isVerified: true,
  };
  const serviceFilterCalls = [];
  Provider.find = () => queryFor([provider], {});
  User.find = () => queryFor([], {});
  Service.find = (filter) => {
    serviceFilterCalls.push(filter);
    if (filter.createdBy) return queryFor([], {});
    return queryFor([{
      _id: serviceId,
      name: 'ARMOD Wire Running',
      category: 'Electrical Services',
      description: 'Original registration description',
      basePrice: 450,
      createdBy: providerUserId,
      isActive: false,
      approvalStatus: 'Pending',
      image: 'original-service-image',
    }], {});
  };
  ProviderServiceVerification.find = () => queryFor([{
    providerUserId,
    status: 'approved',
    publicationStatus: 'published',
    selectedServiceIds: [serviceId],
  }], {});
  Review.aggregate = async () => [];

  const app = express();
  app.use('/api/providers', providerRoutes);
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/providers`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.count, 1);
    assert.equal(body.providers[0].userId.name, 'Approved provider');
    assert.equal(body.providers[0].works[0].name, 'ARMOD Wire Running');
    assert.equal(body.providers[0].works[0].basePrice, 450);
    assert.equal(body.providers[0].works[0].image, 'original-service-image');
    assert.equal(body.providers[0].works[0].description, 'Original registration description');
    const publishedFilter = serviceFilterCalls.find((filter) => filter._id);
    assert.deepEqual(publishedFilter.isActive, undefined);
    assert.equal(publishedFilter.approvalStatus, undefined);
    assert.deepEqual(publishedFilter.isDeleted, { $ne: true });
    assert.deepEqual(publishedFilter.basePrice, { $gt: 0 });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Provider.find = originalProviderFind;
    User.find = originalUserFind;
    Service.find = originalServiceFind;
    ProviderServiceVerification.find = originalVerificationFind;
    Review.aggregate = originalAggregate;
  }
});
