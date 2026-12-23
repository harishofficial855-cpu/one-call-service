import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import AdminCredential from '../models/AdminCredential.js';
import Booking from '../models/Booking.js';
import Commission from '../models/Commission.js';
import Lead from '../models/Lead.js';
import Notification from '../models/Notification.js';
import Provider from '../models/Provider.js';
import ProviderAvailability from '../models/ProviderAvailability.js';
import ProviderBlockedSlot from '../models/ProviderBlockedSlot.js';
import ProviderDeletionAudit from '../models/ProviderDeletionAudit.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import ProviderSlotLock from '../models/ProviderSlotLock.js';
import Review from '../models/Review.js';
import Service from '../models/Service.js';
import ServiceCategory from '../models/ServiceCategory.js';
import Subscription from '../models/Subscription.js';
import TrackingEvent from '../models/TrackingEvent.js';
import User from '../models/User.js';
import adminRoutes from '../routes/adminRoutes.js';
import { errorMiddleware } from '../middleware/errorHandler.js';
import { signJwtToken } from '../utils/jwt.js';

const query = (value) => ({
  select() { return this; },
  session() { return this; },
  lean: async () => value,
  then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
});

const startTestServer = async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRoutes);
  app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
  app.use(errorMiddleware);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return { server, baseUrl: `http://127.0.0.1:${server.address().port}` };
};

const request = (baseUrl, path, token, method = 'GET', body) => fetch(`${baseUrl}${path}`, {
  method,
  headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
  },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

const matchesIds = (ids, value) => ids.some((id) => String(id) === String(value));

test('provider deletion audit is append-only and stores only a hashed provider identity', async () => {
  const providerIdentityHash = 'a'.repeat(64);
  const originalInsertOne = ProviderDeletionAudit.collection.insertOne;
  ProviderDeletionAudit.collection.insertOne = async (document) => ({
    acknowledged: true,
    insertedId: document._id,
  });

  try {
    const audit = new ProviderDeletionAudit({
      eventId: 'provider-deletion-audit-hook-test',
      providerIdentityHash,
      adminId: 'test-admin',
      deletedProfileCount: 1,
      deletedServiceCount: 2,
      deletedUploadCount: 3,
    });
    await audit.save();
    assert.equal(audit.isNew, false);
    assert.equal(audit.providerIdentityHash, providerIdentityHash);
    assert.equal('email' in audit, false);
    assert.equal('phone' in audit, false);
    audit.deletedServiceCount = 100;
    await assert.rejects(audit.save(), /Provider deletion audit records are append-only/);
  } finally {
    ProviderDeletionAudit.collection.insertOne = originalInsertOne;
  }
});

const setupDeletionMocks = ({ priced = false, sharedMapping = false } = {}) => {
  const providerUserId = new mongoose.Types.ObjectId();
  const otherProviderId = new mongoose.Types.ObjectId();
  const customerId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const categoryId = new mongoose.Types.ObjectId();
  const profileId = new mongoose.Types.ObjectId();
  const uploadId = new mongoose.Types.ObjectId();
  const chunkId = new mongoose.Types.ObjectId();
  const providerUser = {
    _id: providerUserId,
    role: 'provider',
    name: 'Legacy Provider',
    email: 'legacy@example.test',
    phone: '9000000000',
    serviceCategory: 'Plumber',
  };
  const users = [
    providerUser,
    { _id: otherProviderId, role: 'provider', name: 'Unaffected Provider' },
    { _id: customerId, role: 'customer', name: 'Unaffected Customer' },
  ];
  const state = {
    users,
    profiles: [{ _id: profileId, userId: providerUserId, documents: {} }],
    services: [{
      _id: serviceId,
      createdBy: sharedMapping ? null : providerUserId,
      basePrice: priced ? 149 : 0,
      originalPrice: null,
      discountPercent: 0,
      inspectionCharge: 0,
      priceType: priced ? 'Fixed' : 'Starting',
      profilePhoto: '',
    }, {
      _id: new mongoose.Types.ObjectId(),
      createdBy: otherProviderId,
      basePrice: 299,
      originalPrice: null,
      discountPercent: 0,
      inspectionCharge: 0,
      priceType: 'Fixed',
      profilePhoto: '',
    }],
    categories: [{ _id: categoryId }],
    uploads: [{ _id: uploadId, metadata: { ownerId: providerUserId.toString() } }],
    chunks: [{ _id: chunkId, files_id: uploadId }],
    audits: [],
    serviceVerification: { providerUserId, selectedServiceIds: [serviceId] },
  };
  const originals = new Map();
  const patch = (model, method, implementation) => {
    const key = `${model.modelName}.${method}`;
    if (!originals.has(key)) originals.set(key, [model, method, model[method]]);
    model[method] = implementation;
  };
  const rawDb = mongoose.connection.db;
  const rawDbDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'db');
  mongoose.connection.db = {
    collection(name) {
      if (name === 'providerUploads.files') {
        return {
          find(filter) {
            const ids = filter.$or?.find((clause) => clause._id)?._id?.$in || [];
            const owner = filter.$or?.find((clause) => clause['metadata.ownerId'])?.['metadata.ownerId'];
            return {
              toArray: async () => state.uploads.filter((file) => (
                (owner && file.metadata?.ownerId === owner) || matchesIds(ids, file._id)
              )),
            };
          },
          async deleteMany(filter) {
            const priorLength = state.uploads.length;
            state.uploads = state.uploads.filter((file) => !matchesIds(filter._id.$in, file._id));
            return { deletedCount: priorLength - state.uploads.length };
          },
          async countDocuments(filter) {
            return state.uploads.filter((file) => matchesIds(filter._id.$in, file._id)).length;
          },
        };
      }
      if (name === 'providerUploads.chunks') {
        return {
          async deleteMany(filter) {
            const priorLength = state.chunks.length;
            state.chunks = state.chunks.filter((chunk) => !matchesIds(filter.files_id.$in, chunk.files_id));
            return { deletedCount: priorLength - state.chunks.length };
          },
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  };

  patch(mongoose, 'startSession', async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  }));
  patch(AdminCredential, 'findById', () => query({ _id: 'admin', passwordHash: 'stored-hash' }));
  patch(User, 'findOne', (filter) => query(
    state.users.find((user) => String(user._id) === String(filter._id) && user.role === filter.role) || null
  ));
  patch(User, 'find', (filter) => query(state.users.filter((user) => {
    if (filter.role && user.role !== filter.role) return false;
    if (filter._id?.$ne && String(user._id) === String(filter._id.$ne)) return false;
    return true;
  })));
  patch(User, 'exists', (filter) => query(
    state.users.some((user) => String(user._id) === String(filter._id) && user.role === filter.role)
      ? { _id: filter._id }
      : null
  ));
  patch(User, 'countDocuments', async (filter) => state.users.filter((user) => {
    if (filter.role && user.role !== filter.role) return false;
    if (filter._id?.$in && !matchesIds(filter._id.$in, user._id)) return false;
    return true;
  }).length);
  patch(User, 'deleteOne', async (filter) => {
    const before = state.users.length;
    state.users = state.users.filter((user) => (
      String(user._id) !== String(filter._id) || user.role !== filter.role
    ));
    return { deletedCount: before - state.users.length };
  });
  patch(Provider, 'find', () => query(state.profiles.filter((profile) => String(profile.userId) === providerUserId.toString())));
  patch(Provider, 'deleteMany', async () => {
    const before = state.profiles.length;
    state.profiles = state.profiles.filter((profile) => String(profile.userId) !== providerUserId.toString());
    return { deletedCount: before - state.profiles.length };
  });
  patch(Provider, 'countDocuments', async (filter) => state.profiles.filter((profile) => String(profile.userId) === String(filter.userId)).length);
  patch(Service, 'find', (filter) => query(state.services.filter((service) => {
    if (filter._id?.$in && !matchesIds(filter._id.$in, service._id)) return false;
    if (filter.createdBy?.$ne && String(service.createdBy) === String(filter.createdBy.$ne)) return false;
    if (filter.createdBy && !filter.createdBy.$ne && String(service.createdBy) !== String(filter.createdBy)) return false;
    return true;
  })));
  patch(Service, 'deleteMany', async (filter) => {
    const before = state.services.length;
    state.services = state.services.filter((service) => String(service.createdBy) !== String(filter.createdBy));
    return { deletedCount: before - state.services.length };
  });
  patch(Service, 'countDocuments', async (filter) => (
    filter._id?.$in
      ? state.services.filter((service) => matchesIds(filter._id.$in, service._id)).length
      : state.services.filter((service) => String(service.createdBy) === String(filter.createdBy)).length
  ));
  patch(ServiceCategory, 'find', () => query(state.categories));
  patch(ServiceCategory, 'countDocuments', async (filter) => state.categories.filter((category) => matchesIds(filter._id.$in, category._id)).length);
  patch(ProviderServiceVerification, 'findOne', () => query(state.serviceVerification));
  patch(ProviderServiceVerification, 'find', () => query([]));
  patch(ProviderServiceVerification, 'deleteMany', async () => ({ deletedCount: 1 }));
  patch(ProviderDeletionAudit, 'create', async (documents) => {
    const audits = documents.map((document) => ({ ...document, _id: new mongoose.Types.ObjectId() }));
    state.audits.push(...audits);
    return audits;
  });
  patch(Notification, 'find', () => query([]));
  patch(Notification, 'deleteMany', async () => ({ deletedCount: 0 }));
  patch(Notification, 'updateOne', async () => ({ modifiedCount: 0 }));
  for (const model of [
    Booking, Commission, Lead, ProviderAvailability, ProviderBlockedSlot,
    ProviderSlotLock, Review, Subscription, TrackingEvent,
  ]) {
    patch(model, 'exists', () => query(null));
    patch(model, 'deleteMany', async () => ({ deletedCount: 0 }));
  }

  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'provider-deletion-test-secret';
  return {
    state,
    providerUserId,
    otherProviderId,
    customerId,
    serviceId,
    token: (id, role) => signJwtToken({ id: String(id), role }),
    restore() {
      for (const [model, method, original] of originals.values()) model[method] = original;
      if (rawDbDescriptor) Object.defineProperty(mongoose.connection, 'db', rawDbDescriptor);
      else if (rawDb === undefined) delete mongoose.connection.db;
      else mongoose.connection.db = rawDb;
      if (previousSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previousSecret;
    },
  };
};

test('admin deletion removes and verifies only the selected provider and associated records', async () => {
  const fixture = setupDeletionMocks();
  const { server, baseUrl } = await startTestServer();
  try {
    const response = await request(
      baseUrl,
      `/api/admin/providers/${fixture.providerUserId}`,
      fixture.token('environment-admin', 'admin'),
      'DELETE',
      { confirmation: 'Legacy Provider' }
    );
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.verification.selectedProviderExists, false);
    assert.equal(body.verification.linkedServicesRemaining, 0);
    assert.equal(body.verification.remainingProviderCount, 1);
    assert.equal(body.verification.customersPreserved, 1);
    assert.equal(body.verification.serviceCategoriesPreserved, 1);
    assert.equal(body.verification.providerUploadsRemaining, 0);
    assert.equal(body.verification.auditRecorded, true);
    assert.equal(fixture.state.users.some((user) => String(user._id) === fixture.providerUserId.toString()), false);
    assert.equal(fixture.state.users.some((user) => String(user._id) === fixture.otherProviderId.toString()), true);
    assert.equal(fixture.state.users.some((user) => String(user._id) === fixture.customerId.toString()), true);
    assert.equal(fixture.state.services.length, 1);
    assert.equal(fixture.state.categories.length, 1);
    assert.equal(fixture.state.uploads.length, 0);
    assert.equal(fixture.state.chunks.length, 0);
    assert.equal(fixture.state.audits.length, 1);
    assert.notEqual(fixture.state.audits[0].providerIdentityHash, fixture.providerUserId.toString());
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fixture.restore();
  }
});

test('provider deletion refuses mismatched confirmation and configured prices', async () => {
  for (const [options, confirmation, expectedStatus] of [
    [{}, 'Wrong name', 400],
    [{ priced: true }, 'Legacy Provider', 409],
  ]) {
    const fixture = setupDeletionMocks(options);
    const { server, baseUrl } = await startTestServer();
    try {
      const response = await request(
        baseUrl,
        `/api/admin/providers/${fixture.providerUserId}`,
        fixture.token('environment-admin', 'admin'),
        'DELETE',
        { confirmation }
      );
      assert.equal(response.status, expectedStatus);
      assert.equal(fixture.state.users.some((user) => String(user._id) === fixture.providerUserId.toString()), true);
      assert.equal(fixture.state.services.length, 2);
      assert.equal(fixture.state.audits.length, 0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      fixture.restore();
    }
  }
});

test('provider deletion refuses services mapped to the provider but owned by another catalog', async () => {
  const fixture = setupDeletionMocks({ sharedMapping: true });
  const { server, baseUrl } = await startTestServer();
  try {
    const response = await request(
      baseUrl,
      `/api/admin/providers/${fixture.providerUserId}`,
      fixture.token('environment-admin', 'admin'),
      'DELETE',
      { confirmation: 'Legacy Provider' }
    );
    assert.equal(response.status, 409);
    assert.equal(fixture.state.users.some((user) => String(user._id) === fixture.providerUserId.toString()), true);
    assert.equal(fixture.state.services.length, 2);
    assert.equal(fixture.state.audits.length, 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fixture.restore();
  }
});

test('provider deletion is restricted to active admins', async () => {
  const fixture = setupDeletionMocks();
  const { server, baseUrl } = await startTestServer();
  try {
    const response = await request(
      baseUrl,
      `/api/admin/providers/${fixture.providerUserId}`,
      fixture.token(fixture.otherProviderId, 'provider'),
      'DELETE',
      { confirmation: 'Legacy Provider' }
    );
    assert.equal(response.status, 403);
    assert.equal(fixture.state.users.some((user) => String(user._id) === fixture.providerUserId.toString()), true);
    assert.equal(fixture.state.services.length, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fixture.restore();
  }
});
