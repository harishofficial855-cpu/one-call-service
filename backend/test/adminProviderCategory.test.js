import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import AdminCredential from '../models/AdminCredential.js';
import Provider from '../models/Provider.js';
import Service from '../models/Service.js';
import ServiceCategory from '../models/ServiceCategory.js';
import User from '../models/User.js';
import adminRoutes from '../routes/adminRoutes.js';
import { signJwtToken } from '../utils/jwt.js';

const queryFor = (result) => ({
  select() { return this; },
  session() { return this; },
  lean: async () => result,
  then(resolve, reject) {
    return Promise.resolve(result).then(resolve, reject);
  },
});

test('admin category assignment persists to provider records and enables work creation without altering existing data', async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originals = {
    startSession: mongoose.startSession,
    adminFindById: AdminCredential.findById,
    providerFindOne: Provider.findOne,
    providerUpdateMany: Provider.updateMany,
    serviceCreate: Service.create,
    serviceExists: Service.exists,
    categoryFindOne: ServiceCategory.findOne,
    userFindOne: User.findOne,
    userFindOneAndUpdate: User.findOneAndUpdate,
  };
  const providerUserId = new mongoose.Types.ObjectId();
  const providerUser = {
    _id: providerUserId,
    role: 'provider',
    name: 'Existing Provider',
    phone: '9000000000',
    serviceCategory: '',
    approvalStatus: 'Approved',
    isActive: true,
  };
  const providerProfile = {
    _id: new mongoose.Types.ObjectId(),
    userId: providerUserId,
    serviceCategory: 'Unrecognized Legacy Category',
    isVerified: true,
    isActive: true,
  };
  const existingWork = {
    _id: new mongoose.Types.ObjectId(),
    createdBy: providerUserId,
    category: 'Unrecognized Legacy Category',
    name: 'Existing Work',
    basePrice: 75,
  };
  const services = [existingWork];
  let activeDynamicCategory = false;

  process.env.JWT_SECRET = 'admin-provider-category-test-secret';
  mongoose.startSession = async () => ({
    withTransaction: async (callback) => callback(),
    endSession: async () => {},
  });
  AdminCredential.findById = () => queryFor({ passwordHash: 'stored-admin-hash' });
  User.findOneAndUpdate = (filter, update, options) => {
    assert.equal(String(filter._id), String(providerUserId));
    assert.equal(filter.role, 'provider');
    assert.ok(options.session);
    Object.assign(providerUser, update.$set);
    return queryFor(providerUser);
  };
  Provider.updateMany = async (filter, update, options) => {
    assert.equal(String(filter.userId), String(providerUserId));
    assert.ok(options.session);
    Object.assign(providerProfile, update.$set);
    return { matchedCount: 1, modifiedCount: 1 };
  };
  User.findOne = (filter) => {
    assert.equal(String(filter._id), String(providerUserId));
    return queryFor(providerUser);
  };
  Provider.findOne = (filter) => {
    assert.equal(String(filter.userId), String(providerUserId));
    return queryFor(providerProfile);
  };
  ServiceCategory.findOne = (filter) => {
    if (filter.name === 'Custom Approved Category' && activeDynamicCategory) {
      return queryFor({ isActive: true });
    }
    if (filter.name === 'Inactive Category') return queryFor({ isActive: false });
    return queryFor(null);
  };
  Service.exists = () => queryFor(false);
  Service.create = async (work) => {
    const savedWork = { _id: new mongoose.Types.ObjectId(), ...work };
    services.push(savedWork);
    return savedWork;
  };

  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    const baseUrl = `http://127.0.0.1:${server.address().port}/api/admin`;
    const providerToken = signJwtToken({ id: String(providerUserId), role: 'provider' });
    const denied = await fetch(`${baseUrl}/providers/${providerUserId}/service-category`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${providerToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ serviceCategory: 'Plumber' }),
    });
    assert.equal(denied.status, 403);

    const adminToken = signJwtToken({ id: 'admin-1', role: 'admin' });
    const headers = { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' };
    const assigned = await fetch(`${baseUrl}/providers/${providerUserId}/service-category`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ serviceCategory: 'Plumber' }),
    });
    assert.equal(assigned.status, 200);
    assert.equal(providerUser.serviceCategory, 'Plumber');
    assert.equal(providerUser.serviceCategoryAdminAssigned, true);
    assert.equal(providerProfile.serviceCategory, 'Plumber');
    assert.equal(providerUser.approvalStatus, 'Approved');
    assert.equal(providerUser.isActive, true);
    assert.equal(providerProfile.isVerified, true);
    assert.equal(providerProfile.isActive, true);

    const rejected = await fetch(`${baseUrl}/providers/${providerUserId}/service-category`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ serviceCategory: 'Unsupported Category' }),
    });
    assert.equal(rejected.status, 400);
    assert.equal(providerUser.serviceCategory, 'Plumber');

    const inactiveCategory = await fetch(`${baseUrl}/providers/${providerUserId}/service-category`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ serviceCategory: 'Inactive Category' }),
    });
    assert.equal(inactiveCategory.status, 400);

    const created = await fetch(`${baseUrl}/providers/${providerUserId}/works`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Pipe Repair', basePrice: 10000 }),
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    assert.equal(createdBody.work.category, 'Plumber');
    assert.equal(createdBody.work.basePrice, 10000);
    assert.equal(services.length, 2);
    assert.equal(services[0], existingWork);
    assert.equal(existingWork.name, 'Existing Work');
    assert.equal(existingWork.basePrice, 75);

    activeDynamicCategory = true;
    const assignedDynamicCategory = await fetch(`${baseUrl}/providers/${providerUserId}/service-category`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ serviceCategory: 'Custom Approved Category' }),
    });
    assert.equal(assignedDynamicCategory.status, 200);
    assert.equal(providerUser.serviceCategory, 'Custom Approved Category');
    assert.equal(providerProfile.serviceCategory, 'Custom Approved Category');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    mongoose.startSession = originals.startSession;
    AdminCredential.findById = originals.adminFindById;
    Provider.findOne = originals.providerFindOne;
    Provider.updateMany = originals.providerUpdateMany;
    Service.create = originals.serviceCreate;
    Service.exists = originals.serviceExists;
    ServiceCategory.findOne = originals.categoryFindOne;
    User.findOne = originals.userFindOne;
    User.findOneAndUpdate = originals.userFindOneAndUpdate;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
