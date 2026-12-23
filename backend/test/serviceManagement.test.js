import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import AdminCredential from '../models/AdminCredential.js';
import Service from '../models/Service.js';
import ServiceAdminAudit from '../models/ServiceAdminAudit.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import User from '../models/User.js';
import adminRoutes from '../routes/adminRoutes.js';
import serviceRoutes from '../routes/serviceRoutes.js';
import { errorMiddleware } from '../middleware/errorHandler.js';
import { signJwtToken } from '../utils/jwt.js';

const query = (value) => ({
  select() { return this; },
  session() { return this; },
  sort() { return this; },
  populate() { return this; },
  lean: async () => value,
});

const startTestServer = async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/services', serviceRoutes);
  app.use('/api/admin', adminRoutes);
  app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
  app.use(errorMiddleware);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
};

const request = (baseUrl, path, token, method = 'GET', body) => fetch(`${baseUrl}${path}`, {
  method,
  headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
  },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

const setupAuth = () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'service-management-test-secret';
  const originalAdminCredentialFindById = AdminCredential.findById;
  AdminCredential.findById = () => query({ _id: 'admin', passwordHash: 'stored-hash' });
  return {
    restore() {
      AdminCredential.findById = originalAdminCredentialFindById;
      if (previousSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previousSecret;
    },
    token: (id, role) => signJwtToken({ id, role }),
  };
};

test('admin can manage provider-owned services through audited admin endpoints', async () => {
  const auth = setupAuth();
  const originals = {
    startSession: mongoose.startSession,
    serviceFind: Service.find,
    serviceFindById: Service.findById,
    serviceFindOneAndUpdate: Service.findOneAndUpdate,
    auditCreate: ServiceAdminAudit.create,
    userFindById: User.findById,
  };
  const providerId = new mongoose.Types.ObjectId().toString();
  const editableId = new mongoose.Types.ObjectId().toString();
  const rejectedId = new mongoose.Types.ObjectId().toString();
  const archivedId = new mongoose.Types.ObjectId().toString();
  const owner = {
    _id: providerId,
    role: 'provider',
    approvalStatus: 'Approved',
    isActive: true,
    name: 'Approved Provider',
    email: 'approved-provider@example.test',
  };
  const records = new Map([
    [editableId, {
      _id: new mongoose.Types.ObjectId(editableId),
      name: 'Fan repair',
      category: 'Plumber',
      basePrice: 100,
      createdBy: new mongoose.Types.ObjectId(providerId),
      approvalStatus: 'Pending',
      moderationStatus: 'Active',
      isActive: false,
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      __v: 0,
    }],
    [rejectedId, {
      _id: new mongoose.Types.ObjectId(rejectedId),
      name: 'Pipe repair',
      category: 'Plumber',
      basePrice: 200,
      createdBy: new mongoose.Types.ObjectId(providerId),
      approvalStatus: 'Pending',
      moderationStatus: 'Active',
      isActive: false,
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      __v: 0,
    }],
    [archivedId, {
      _id: new mongoose.Types.ObjectId(archivedId),
      name: 'Light repair',
      category: 'Plumber',
      basePrice: 300,
      createdBy: new mongoose.Types.ObjectId(providerId),
      approvalStatus: 'Approved',
      moderationStatus: 'Active',
      isActive: true,
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      __v: 0,
    }],
  ]);
  const audits = [];

  mongoose.startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  let populateProjection = '';
  Service.find = () => ({
    sort() { return this; },
    populate(path, fields) {
      assert.equal(path, 'createdBy');
      populateProjection = fields;
      return this;
    },
    lean: async () => [...records.values()].map((record) => ({
      ...record,
      createdBy: { ...owner, _id: record.createdBy },
    })),
  });
  Service.findById = (id) => query(records.get(String(id)));
  Service.findOneAndUpdate = async (filter, update) => {
    const current = records.get(String(filter._id));
    if (!current) return null;
    const updated = {
      ...current,
      ...update.$set,
      __v: (current.__v || 0) + 1,
      updatedAt: new Date(),
    };
    records.set(String(filter._id), updated);
    return updated;
  };
  ServiceAdminAudit.create = async (entries) => {
    audits.push(...entries);
    return entries;
  };
  User.findById = (id) => query(String(id) === providerId ? owner : null);

  const { server, baseUrl } = await startTestServer();
  const adminToken = auth.token('environment-admin', 'admin');
  try {
    const listResponse = await request(baseUrl, '/api/admin/services', adminToken);
    assert.equal(listResponse.status, 200);
    const listBody = await listResponse.json();
    assert.equal(listBody.count, 3);
    assert.equal(String(listBody.services[0].createdBy._id), providerId);
    assert.equal(listBody.services[0].createdBy.name, 'Approved Provider');
    assert.equal(listBody.services[0].createdBy.email, 'approved-provider@example.test');
    assert.match(populateProjection, /name email phone role approvalStatus isActive/);

    const updateResponse = await request(
      baseUrl,
      `/api/admin/services/${editableId}`,
      adminToken,
      'PUT',
      { basePrice: 149, commissionPercent: 12 }
    );
    assert.equal(updateResponse.status, 200);
    const updated = (await updateResponse.json()).service;
    assert.equal(updated.basePrice, 149);
    assert.equal(updated.commissionPercent, 12);
    assert.equal(String(updated.createdBy), providerId);
    assert.equal(audits.at(-1).action, 'updated');
    assert.equal(String(audits.at(-1).serviceId), editableId);

    const approveResponse = await request(
      baseUrl,
      `/api/admin/services/${editableId}/status`,
      adminToken,
      'PATCH',
      { action: 'approve' }
    );
    assert.equal(approveResponse.status, 200);
    assert.equal(records.get(editableId).approvalStatus, 'Approved');
    assert.equal(records.get(editableId).isActive, true);
    assert.equal(audits.at(-1).action, 'approved');

    for (const [action, expectedActive] of [['deactivate', false], ['activate', true]]) {
      const response = await request(
        baseUrl,
        `/api/admin/services/${editableId}/status`,
        adminToken,
        'PATCH',
        { action }
      );
      assert.equal(response.status, 200);
      assert.equal(records.get(editableId).isActive, expectedActive);
      assert.equal(audits.at(-1).action, `${action}d`);
    }

    const rejectResponse = await request(
      baseUrl,
      `/api/admin/services/${rejectedId}/status`,
      adminToken,
      'PATCH',
      { action: 'reject', reason: 'Incomplete service details' }
    );
    assert.equal(rejectResponse.status, 200);
    assert.equal(records.get(rejectedId).approvalStatus, 'Rejected');
    assert.equal(records.get(rejectedId).isActive, false);
    assert.equal(audits.at(-1).action, 'rejected');
    assert.equal(audits.at(-1).reason, 'Incomplete service details');

    const suspendResponse = await request(
      baseUrl,
      `/api/admin/services/${editableId}/status`,
      adminToken,
      'PATCH',
      { action: 'suspend', reason: 'Safety review' }
    );
    assert.equal(suspendResponse.status, 200);
    assert.equal(records.get(editableId).moderationStatus, 'Suspended');
    assert.equal(records.get(editableId).isActive, false);
    assert.equal(audits.at(-1).action, 'suspended');

    const unsuspendResponse = await request(
      baseUrl,
      `/api/admin/services/${editableId}/status`,
      adminToken,
      'PATCH',
      { action: 'unsuspend' }
    );
    assert.equal(unsuspendResponse.status, 200);
    assert.equal(records.get(editableId).moderationStatus, 'Active');
    assert.equal(records.get(editableId).isActive, false);

    const deleteResponse = await request(
      baseUrl,
      `/api/admin/services/${archivedId}`,
      adminToken,
      'DELETE'
    );
    assert.equal(deleteResponse.status, 200);
    assert.equal(records.has(archivedId), true);
    assert.equal(records.get(archivedId).isActive, false);
    assert.ok(records.get(archivedId).deletedAt);
    assert.equal(audits.at(-1).action, 'deleted');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    mongoose.startSession = originals.startSession;
    Service.find = originals.serviceFind;
    Service.findById = originals.serviceFindById;
    Service.findOneAndUpdate = originals.serviceFindOneAndUpdate;
    ServiceAdminAudit.create = originals.auditCreate;
    User.findById = originals.userFindById;
    auth.restore();
  }
});

test('admin service list resolves legacy provider details through an explicit verification link', async () => {
  const auth = setupAuth();
  const originals = {
    serviceFind: Service.find,
    providerVerificationFind: ProviderServiceVerification.find,
  };
  const serviceId = new mongoose.Types.ObjectId();
  const providerAccount = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Verified Legacy Provider',
    email: 'legacy-provider@example.test',
    phone: '9000000001',
    role: 'provider',
    approvalStatus: 'Pending',
    isActive: true,
  };
  Service.find = () => query([{
    _id: serviceId,
    name: 'Legacy plumbing',
    providerName: 'Legacy Provider',
    phone: '9000000001',
    createdBy: null,
  }]);
  ProviderServiceVerification.find = () => query([{
    providerUserId: providerAccount,
    selectedServiceIds: [serviceId],
  }]);

  const { server, baseUrl } = await startTestServer();
  try {
    const response = await request(
      baseUrl,
      '/api/admin/services',
      auth.token('environment-admin', 'admin')
    );
    assert.equal(response.status, 200);
    const { services } = await response.json();
    assert.equal(services[0].providerAccount.email, providerAccount.email);
    assert.equal(services[0].providerAccount.approvalStatus, 'Pending');
    assert.equal(services[0].providerLinkStatus, 'linked');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Service.find = originals.serviceFind;
    ProviderServiceVerification.find = originals.providerVerificationFind;
    auth.restore();
  }
});

test('provider service writes enforce ownership and ignore client-supplied identity', async () => {
  const auth = setupAuth();
  const originals = {
    serviceCreate: Service.create,
    serviceFindOne: Service.findOne,
    serviceFindOneAndUpdate: Service.findOneAndUpdate,
    userFindById: User.findById,
  };
  const providerId = new mongoose.Types.ObjectId().toString();
  const otherProviderId = new mongoose.Types.ObjectId().toString();
  const serviceId = new mongoose.Types.ObjectId().toString();
  const provider = {
    _id: providerId,
    role: 'provider',
    approvalStatus: 'Approved',
    isActive: true,
    name: 'Real Provider',
    phone: '9000000001',
    profilePhoto: '/provider.png',
    experience: '5 years',
  };
  let created;
  let updateFilter;
  let updateDocument;
  const providerManagedService = {
    _id: serviceId,
    createdBy: providerId,
    approvalStatus: 'Approved',
    moderationStatus: 'Active',
    isActive: false,
    async save() { return this; },
  };

  User.findById = (id) => query(String(id) === providerId ? provider : {
    _id: String(id),
    role: 'provider',
    approvalStatus: 'Approved',
    isActive: true,
  });
  Service.create = async (service) => {
    created = service;
    return { ...service, _id: serviceId };
  };
  Service.findOneAndUpdate = async (filter, update) => {
    updateFilter = filter;
    updateDocument = update;
    if (String(filter.createdBy) !== providerId || String(filter._id) !== serviceId) return null;
    return { _id: serviceId, ...update.$set };
  };
  Service.findOne = async (filter) => (
    String(filter.createdBy) === providerId && String(filter._id) === serviceId
      ? providerManagedService
      : null
  );

  const { server, baseUrl } = await startTestServer();
  const providerToken = auth.token(providerId, 'provider');
  const otherToken = auth.token(otherProviderId, 'provider');
  const customerToken = auth.token(new mongoose.Types.ObjectId().toString(), 'customer');
  try {
    const createResponse = await request(
      baseUrl,
      '/api/services',
      providerToken,
      'POST',
      {
        name: 'Fan repair',
        category: 'Plumber',
        basePrice: 149,
        providerName: 'Impersonated Name',
        phone: '9111111111',
      }
    );
    assert.equal(createResponse.status, 201);
    assert.equal(created.createdBy, providerId);
    assert.equal(created.providerName, 'Real Provider');
    assert.equal(created.phone, '9000000001');
    assert.equal(created.approvalStatus, 'Pending');
    assert.equal(created.isActive, false);

    const ownUpdate = await request(
      baseUrl,
      `/api/services/provider/${serviceId}`,
      providerToken,
      'PUT',
      { name: 'Updated fan repair', basePrice: 199 }
    );
    assert.equal(ownUpdate.status, 200);
    assert.equal(String(updateFilter.createdBy), providerId);
    assert.equal(updateDocument.$set.approvalStatus, 'Pending');
    assert.equal(updateDocument.$set.isActive, false);
    assert.equal('createdBy' in updateDocument.$set, false);

    const activateResponse = await request(
      baseUrl,
      `/api/services/provider/${serviceId}/status`,
      providerToken,
      'PATCH',
      { isActive: true }
    );
    assert.equal(activateResponse.status, 200);
    assert.equal(providerManagedService.isActive, true);

    const deactivateResponse = await request(
      baseUrl,
      `/api/services/provider/${serviceId}/status`,
      providerToken,
      'PATCH',
      { isActive: false }
    );
    assert.equal(deactivateResponse.status, 200);
    assert.equal(providerManagedService.isActive, false);

    const otherUpdate = await request(
      baseUrl,
      `/api/services/provider/${serviceId}`,
      otherToken,
      'PUT',
      { name: 'Unauthorized edit' }
    );
    assert.equal(otherUpdate.status, 404);
    assert.equal(String(updateFilter.createdBy), otherProviderId);

    const spoofOwnerUpdate = await request(
      baseUrl,
      `/api/services/provider/${serviceId}`,
      providerToken,
      'PUT',
      { name: 'Spoofed owner', createdBy: otherProviderId }
    );
    assert.equal(spoofOwnerUpdate.status, 400);

    const customerWrite = await request(
      baseUrl,
      '/api/services',
      customerToken,
      'POST',
      { name: 'Not allowed', category: 'Plumber' }
    );
    assert.equal(customerWrite.status, 403);

    const unauthenticatedAdmin = await request(baseUrl, '/api/admin/services');
    assert.equal(unauthenticatedAdmin.status, 401);
    const providerAdmin = await request(baseUrl, '/api/admin/services', providerToken);
    assert.equal(providerAdmin.status, 403);

    const legacyWrite = await request(
      baseUrl,
      `/api/services/${serviceId}`,
      auth.token('environment-admin', 'admin'),
      'PUT',
      { name: 'Use dedicated admin route' }
    );
    assert.equal(legacyWrite.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Service.create = originals.serviceCreate;
    Service.findOne = originals.serviceFindOne;
    Service.findOneAndUpdate = originals.serviceFindOneAndUpdate;
    User.findById = originals.userFindById;
    auth.restore();
  }
});

test('admin cannot approve a provider service before the provider account is approved', async () => {
  const auth = setupAuth();
  const originals = {
    startSession: mongoose.startSession,
    serviceFindById: Service.findById,
    serviceFindOneAndUpdate: Service.findOneAndUpdate,
    auditCreate: ServiceAdminAudit.create,
    userFindById: User.findById,
  };
  const providerId = new mongoose.Types.ObjectId().toString();
  const serviceId = new mongoose.Types.ObjectId().toString();
  let mutationCalled = false;
  mongoose.startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  Service.findById = () => query({
    _id: new mongoose.Types.ObjectId(serviceId),
    createdBy: new mongoose.Types.ObjectId(providerId),
    approvalStatus: 'Pending',
    moderationStatus: 'Active',
    isActive: false,
    updatedAt: new Date(),
  });
  Service.findOneAndUpdate = async () => {
    mutationCalled = true;
    return null;
  };
  ServiceAdminAudit.create = async () => [];
  User.findById = () => query({
    _id: providerId,
    role: 'provider',
    approvalStatus: 'Pending',
    isActive: true,
  });

  const { server, baseUrl } = await startTestServer();
  try {
    const response = await request(
      baseUrl,
      `/api/admin/services/${serviceId}/status`,
      auth.token('environment-admin', 'admin'),
      'PATCH',
      { action: 'approve' }
    );
    assert.equal(response.status, 409);
    assert.equal(mutationCalled, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    mongoose.startSession = originals.startSession;
    Service.findById = originals.serviceFindById;
    Service.findOneAndUpdate = originals.serviceFindOneAndUpdate;
    ServiceAdminAudit.create = originals.auditCreate;
    User.findById = originals.userFindById;
    auth.restore();
  }
});

test('admin cannot approve an unlinked legacy provider service', async () => {
  const auth = setupAuth();
  const originals = {
    startSession: mongoose.startSession,
    serviceFindById: Service.findById,
    serviceFindOneAndUpdate: Service.findOneAndUpdate,
    auditCreate: ServiceAdminAudit.create,
    providerVerificationFind: ProviderServiceVerification.find,
  };
  const serviceId = new mongoose.Types.ObjectId().toString();
  let mutationCalled = false;
  mongoose.startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  Service.findById = () => query({
    _id: new mongoose.Types.ObjectId(serviceId),
    createdBy: null,
    providerName: 'Legacy Provider',
    phone: '9000000001',
    approvalStatus: 'Pending',
    moderationStatus: 'Active',
    isActive: false,
    updatedAt: new Date(),
  });
  ProviderServiceVerification.find = () => query([]);
  Service.findOneAndUpdate = async () => {
    mutationCalled = true;
    return null;
  };
  ServiceAdminAudit.create = async () => [];

  const { server, baseUrl } = await startTestServer();
  try {
    const response = await request(
      baseUrl,
      `/api/admin/services/${serviceId}/status`,
      auth.token('environment-admin', 'admin'),
      'PATCH',
      { action: 'approve' }
    );
    assert.equal(response.status, 409);
    assert.match((await response.json()).message, /Link this service to a provider account/);
    assert.equal(mutationCalled, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    mongoose.startSession = originals.startSession;
    Service.findById = originals.serviceFindById;
    Service.findOneAndUpdate = originals.serviceFindOneAndUpdate;
    ServiceAdminAudit.create = originals.auditCreate;
    ProviderServiceVerification.find = originals.providerVerificationFind;
    auth.restore();
  }
});
