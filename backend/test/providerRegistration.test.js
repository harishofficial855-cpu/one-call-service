import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import Doctor from '../models/Doctor.js';
import Hospital from '../models/Hospital.js';
import Provider from '../models/Provider.js';
import ProviderPhoneVerification from '../models/ProviderPhoneVerification.js';
import Service from '../models/Service.js';
import User from '../models/User.js';
import Booking from '../models/Booking.js';
import authRoutes from '../routes/authRoutes.js';
import providerRoutes from '../routes/providerRoutes.js';
import { signJwtToken } from '../utils/jwt.js';
import { createProviderRegistrationHandler } from '../controllers/authController.js';
import { updateRegistrationStatus } from '../controllers/adminRegistrationController.js';

const captureResponse = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(statusCode) { this.statusCode = statusCode; return this; },
    json(body) { resolve({ statusCode: this.statusCode, body }); return this; },
  };
  handler(req, res, reject);
});

test('provider applications require a verified mobile and submit without a payment step', async (t) => {
  const originals = [
    [User, 'exists', User.exists],
    [User, 'create', User.create],
    [User, 'find', User.find],
    [Hospital, 'exists', Hospital.exists],
    [Doctor, 'exists', Doctor.exists],
    [Provider, 'create', Provider.create],
    [Provider, 'deleteOne', Provider.deleteOne],
    [Service, 'create', Service.create],
    [Service, 'deleteMany', Service.deleteMany],
    [ProviderPhoneVerification, 'findOneAndUpdate', ProviderPhoneVerification.findOneAndUpdate],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const userId = new mongoose.Types.ObjectId();
  let createdUser;
  let createdProvider;
  let phoneVerified = false;
  let userCreateCount = 0;
  User.exists = async () => false;
  Hospital.exists = async () => false;
  Doctor.exists = async () => false;
  User.create = async (values) => {
    userCreateCount += 1;
    createdUser = { ...values, _id: userId, save: async () => {} };
    return createdUser;
  };
  User.find = () => ({ select: async () => [] });
  Provider.create = async (values) => {
    createdProvider = { ...values, _id: new mongoose.Types.ObjectId() };
    return createdProvider;
  };
  Provider.deleteOne = async () => ({ deletedCount: 1 });
  Service.create = async (values) => values;
  Service.deleteMany = async () => ({ deletedCount: 1 });
  ProviderPhoneVerification.findOneAndUpdate = async (filter) => {
    assert.equal(filter.phone, '919876543210');
    return phoneVerified ? { _id: new mongoose.Types.ObjectId() } : null;
  };

  const handler = createProviderRegistrationHandler({
    storeUploads: async (files, ownerId) => {
      assert.equal(String(ownerId), String(userId));
      assert.ok(files.profilePhoto[0]);
      assert.ok(files.identityDocument[0]);
      return {
        profilePhoto: 'data:image/png;base64,dGVzdA==',
        documents: { identity: '507f1f77bcf86cd799439013' },
      };
    },
    deleteUploads: async () => {},
  });
  const request = {
    body: {
      firstName: 'Priya',
      lastName: 'Provider',
      phone: '+91 9876543210',
      email: 'priya@example.test',
      password: 'valid-provider-password',
      confirmPassword: 'valid-provider-password',
      serviceCategory: 'Plumber',
      experience: '3 years',
      location: 'Hyderabad',
      description: 'Residential plumbing services',
      phoneVerificationToken: 'a'.repeat(64),
    },
    files: {
      profilePhoto: [{ originalname: 'profile.png' }],
      identityDocument: [{ originalname: 'identity.pdf' }],
    },
  };
  const denied = await captureResponse(handler, request);
  assert.equal(denied.statusCode, 403);
  assert.equal(userCreateCount, 0);

  phoneVerified = true;
  const response = await captureResponse(handler, request);

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.success, true);
  assert.equal(response.body.provider.approvalStatus, 'Pending');
  assert.equal('payment' in response.body, false);
  assert.equal(createdUser.profilePhoto, 'data:image/png;base64,dGVzdA==');
  assert.deepEqual(createdProvider.documents, { identity: '507f1f77bcf86cd799439013' });
  assert.equal('registrationPaymentStatus' in createdProvider, false);
});

test('admin can approve a provider application without a payment record', async (t) => {
  const originals = [
    [User, 'findOneAndUpdate', User.findOneAndUpdate],
    [Provider, 'updateOne', Provider.updateOne],
    [Service, 'updateMany', Service.updateMany],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const userId = new mongoose.Types.ObjectId();
  const updatedUser = {
    _id: userId,
    role: 'provider',
    approvalStatus: 'Approved',
    isActive: true,
    select: async () => updatedUser,
  };
  User.findOneAndUpdate = () => ({ select: async () => updatedUser });
  Provider.updateOne = async () => ({ matchedCount: 1 });
  Service.updateMany = async () => ({ matchedCount: 1 });

  const response = await captureResponse(updateRegistrationStatus, {
    params: { role: 'provider', id: String(userId) },
    body: { approvalStatus: 'Approved' },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.registration.approvalStatus, 'Approved');
});

test('provider schema no longer defines registration payment fields', () => {
  assert.equal(Provider.schema.path('registrationPaymentStatus'), undefined);
  assert.equal(Provider.schema.path('registrationPaidAt'), undefined);
});

test('approved providers can log in and manage bookings when legacy fee fields are pending', async (t) => {
  const originals = [
    [User, 'findOne', User.findOne],
    [Provider, 'findOne', Provider.findOne],
    [Booking, 'find', Booking.find],
  ];
  const previousSecret = process.env.JWT_SECRET;
  t.after(() => {
    originals.forEach(([model, name, original]) => { model[name] = original; });
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  const userId = new mongoose.Types.ObjectId();
  const account = {
    _id: userId,
    name: 'Approved Provider',
    email: 'approved@example.test',
    phone: '9876543210',
    role: 'provider',
    approvalStatus: 'Approved',
    isActive: true,
    matchPassword: async () => true,
  };
  User.findOne = () => ({ select: async () => account });
  Provider.findOne = () => Promise.resolve({
    _id: new mongoose.Types.ObjectId(),
    isActive: true,
    isVerified: true,
    registrationPaymentStatus: 'Pending',
  });
  Booking.find = () => ({
    populate() { return this; },
    sort() { return this; },
    lean: async () => [],
  });
  process.env.JWT_SECRET = 'provider-free-registration-test-secret';

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/providers', providerRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    account.approvalStatus = 'Pending';
    const pendingLogin = await fetch(`${baseUrl}/api/auth/provider/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: account.email, password: 'valid-password' }),
    });
    assert.equal(pendingLogin.status, 403);

    account.approvalStatus = 'Approved';
    const login = await fetch(`${baseUrl}/api/auth/provider/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: account.email, password: 'valid-password' }),
    });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    const bookings = await fetch(`${baseUrl}/api/providers/bookings`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(bookings.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
