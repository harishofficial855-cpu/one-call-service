import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import Provider from '../models/Provider.js';
import Service from '../models/Service.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import User from '../models/User.js';
import {
  createAdminProviderWork,
  updateAdminProviderWork,
  updateOwnProviderWork,
} from '../controllers/providerWorkController.js';
import adminRoutes from '../routes/adminRoutes.js';
import providerRoutes from '../routes/providerRoutes.js';
import { signJwtToken } from '../utils/jwt.js';

const invoke = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(statusCode) { this.statusCode = statusCode; return this; },
    json(body) { resolve({ statusCode: this.statusCode, body }); return this; },
  };
  handler(req, res, reject);
});

test('provider work updates are scoped to the authenticated owner and allow fixed-price changes', async (t) => {
  const originals = [
    [User, 'findOne', User.findOne],
    [Provider, 'findOne', Provider.findOne],
    [Service, 'findOneAndUpdate', Service.findOneAndUpdate],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const ownerId = new mongoose.Types.ObjectId();
  const otherOwnerId = new mongoose.Types.ObjectId();
  const workId = new mongoose.Types.ObjectId();
  User.findOne = (filter) => ({
    select: async () => ({
      _id: filter._id,
      role: 'provider',
      name: 'Owner Provider',
      phone: '9876543210',
      isActive: true,
      approvalStatus: 'Approved',
    }),
  });
  Provider.findOne = (filter) => ({
    select: async () => ({
      userId: filter.userId,
      serviceCategory: 'Plumber',
      isActive: true,
      isVerified: true,
    }),
  });
  let observedFilter;
  let observedUpdate;
  Service.findOneAndUpdate = async (filter, update) => {
    observedFilter = filter;
    observedUpdate = update;
    const ownerFilter = filter.$or.find((condition) => condition.createdBy)?.createdBy;
    return String(ownerFilter) === String(ownerId)
      ? { _id: workId, name: update.$set.name, basePrice: update.$set.basePrice, createdBy: ownerId }
      : null;
  };

  const saved = await invoke(updateOwnProviderWork, {
    user: { id: String(ownerId), role: 'provider' },
    params: { workId: String(workId) },
    body: { name: 'Tap repair', basePrice: 299, createdBy: String(otherOwnerId) },
  });
  assert.equal(saved.statusCode, 200);
  assert.equal(String(observedFilter.$or.find((condition) => condition.createdBy).createdBy), String(ownerId));
  assert.deepEqual(observedUpdate.$set, { name: 'Tap repair', basePrice: 299 });
  assert.equal(String(saved.body.work.createdBy), String(ownerId));

  const denied = await invoke(updateOwnProviderWork, {
    user: { id: String(otherOwnerId), role: 'provider' },
    params: { workId: String(workId) },
    body: { name: 'Unauthorized change', basePrice: 1 },
  });
  assert.equal(denied.statusCode, 404);
  assert.equal(String(observedFilter.$or.find((condition) => condition.createdBy).createdBy), String(otherOwnerId));
});

test('admin can add work for a registered provider using server-owned identity', async (t) => {
  const originals = [
    [User, 'findOne', User.findOne],
    [Provider, 'findOne', Provider.findOne],
    [Service, 'create', Service.create],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const ownerId = new mongoose.Types.ObjectId();
  User.findOne = (filter) => ({
    select: async () => ({
      _id: filter._id,
      role: 'provider',
      name: 'Trusted Provider',
      phone: '9876543210',
      approvalStatus: 'Approved',
      isActive: true,
    }),
  });
  Provider.findOne = (filter) => ({
    select: async () => ({
      userId: filter.userId,
      serviceCategory: 'Plumber',
      location: 'Hyderabad',
      isActive: true,
      isVerified: true,
    }),
  });
  let created;
  Service.create = async (document) => {
    created = document;
    return document;
  };

  const response = await invoke(createAdminProviderWork, {
    params: { providerUserId: String(ownerId) },
    body: {
      name: 'Pipe leak repair',
      basePrice: 550,
      providerName: 'Untrusted name',
      phone: '0000000000',
      createdBy: String(new mongoose.Types.ObjectId()),
    },
    user: { id: 'admin-account', role: 'admin' },
  });
  assert.equal(response.statusCode, 201);
  assert.equal(created.name, 'Pipe leak repair');
  assert.equal(created.basePrice, 550);
  assert.equal(created.providerName, 'Trusted Provider');
  assert.equal(created.phone, '9876543210');
  assert.equal(String(created.createdBy), String(ownerId));
  assert.equal(created.serviceLocation, 'Hyderabad');
});

test('admin cannot edit a legacy work linked to multiple providers', async (t) => {
  const originals = [
    [User, 'findOne', User.findOne],
    [Provider, 'findOne', Provider.findOne],
    [ProviderServiceVerification, 'findOne', ProviderServiceVerification.findOne],
    [ProviderServiceVerification, 'find', ProviderServiceVerification.find],
    [Service, 'findOneAndUpdate', Service.findOneAndUpdate],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const ownerId = new mongoose.Types.ObjectId();
  const otherOwnerId = new mongoose.Types.ObjectId();
  const workId = new mongoose.Types.ObjectId();
  User.findOne = (filter) => ({
    select: async () => ({
      _id: filter._id,
      role: 'provider',
      name: 'Owner Provider',
      phone: '9876543210',
      isActive: true,
      approvalStatus: 'Approved',
    }),
  });
  Provider.findOne = (filter) => ({
    select: async () => ({ userId: filter.userId, serviceCategory: 'Plumber' }),
  });
  ProviderServiceVerification.findOne = () => ({
    select: () => ({
      lean: async () => ({ selectedServiceIds: [workId] }),
    }),
  });
  ProviderServiceVerification.find = () => ({
    select: () => ({
      lean: async () => [
        { providerUserId: ownerId, selectedServiceIds: [workId] },
        { providerUserId: otherOwnerId, selectedServiceIds: [workId] },
      ],
    }),
  });
  let observedFilter;
  Service.findOneAndUpdate = async (filter) => {
    observedFilter = filter;
    return null;
  };

  const response = await invoke(updateAdminProviderWork, {
    params: { providerUserId: String(ownerId), workId: String(workId) },
    body: { name: 'Updated legacy work', basePrice: 700 },
    user: { id: 'admin-account', role: 'admin' },
  });

  assert.equal(response.statusCode, 404);
  assert.deepEqual(observedFilter.$or[1]._id.$in, []);
});

test('service-work routes require the correct portal role', async (t) => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'provider-work-route-test-secret';
  t.after(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const app = express();
  app.use('/api/providers', providerRoutes);
  app.use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const providerToken = signJwtToken({ id: 'provider-user', role: 'provider' });
    const customerToken = signJwtToken({ id: 'customer-user', role: 'customer' });
    const adminWorks = `${base}/admin/providers/507f1f77bcf86cd799439011/works`;
    const providerWorks = `${base}/providers/my/works`;
    assert.equal((await fetch(adminWorks)).status, 401);
    assert.equal((await fetch(adminWorks, { headers: { Authorization: `Bearer ${providerToken}` } })).status, 403);
    assert.equal((await fetch(providerWorks, { headers: { Authorization: `Bearer ${customerToken}` } })).status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
