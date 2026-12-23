import test from 'node:test';
import assert from 'node:assert/strict';
import Booking from '../models/Booking.js';
import Notification from '../models/Notification.js';
import Provider from '../models/Provider.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import Service from '../models/Service.js';
import User from '../models/User.js';
import { createBooking } from '../controllers/bookingController.js';

const invoke = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(statusCode) { this.statusCode = statusCode; return this; },
    json(body) { resolve({ statusCode: this.statusCode, body }); return this; },
  };
  handler(req, res, reject);
});

test('work booking uses the saved price and sends the request only to its provider', async (t) => {
  const originals = [
    [Service, 'findOne', Service.findOne],
    [ProviderServiceVerification, 'find', ProviderServiceVerification.find],
    [Provider, 'find', Provider.find],
    [User, 'exists', User.exists],
    [Booking, 'distinct', Booking.distinct],
    [Booking, 'exists', Booking.exists],
    [Booking.prototype, 'save', Booking.prototype.save],
    [Notification, 'insertMany', Notification.insertMany],
  ];
  t.after(() => originals.forEach(([target, name, original]) => { target[name] = original; }));

  const providerUserId = '507f1f77bcf86cd799439011';
  const providerProfileId = '507f1f77bcf86cd799439012';
  const customerId = '507f1f77bcf86cd799439013';
  const serviceId = '507f1f77bcf86cd799439014';
  const provider = { _id: providerProfileId, userId: providerUserId };
  const work = {
    _id: serviceId,
    name: 'Tap repair',
    category: 'Plumber',
    basePrice: 349,
    createdBy: providerUserId,
    isActive: true,
  };
  Service.findOne = async (filter) => {
    assert.deepEqual(filter, { _id: serviceId, isActive: true });
    return work;
  };
  Provider.find = (filter) => ({
    select: async () => {
      if (filter.serviceCategory) return [provider];
      return [{ userId: providerUserId }];
    },
  });
  User.exists = async (filter) => {
    assert.deepEqual(filter, {
      _id: providerUserId,
      role: 'provider',
      isActive: true,
      approvalStatus: 'Approved',
    });
    return true;
  };
  Booking.distinct = async () => [];
  Booking.exists = async () => false;
  Booking.prototype.save = async function saveBooking() {
    this.bookingId = 'OCS-TEST-WORK-BOOKING';
    return this;
  };
  let notifications = [];
  Notification.insertMany = async (entries) => {
    notifications = entries;
    return [];
  };

  const date = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const response = await invoke(createBooking, {
    user: { id: customerId, role: 'customer' },
    body: {
      serviceId,
      date,
      timeSlot: '10:00',
      location: { street: '1 Main Road', area: 'Central', city: 'Hyderabad', pincode: '500001' },
      customerDetails: { fullName: 'Customer One', phone: '9876543210', email: 'customer@example.test' },
      serviceAmount: 1,
      finalAmount: 1,
    },
  });

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.booking.serviceName, 'Tap repair');
  assert.equal(response.body.booking.serviceAmount, 349);
  assert.equal(response.body.booking.finalAmount, 349);
  assert.deepEqual(response.body.booking.eligibleProviderIds.map(String), [providerProfileId]);
  assert.equal(response.body.booking.status, 'Pending');
  assert.equal(notifications.length, 2);
  assert.equal(String(notifications[1].userId), providerUserId);

  Service.findOne = async () => ({ ...work, createdBy: null });
  ProviderServiceVerification.find = (filter) => {
    assert.deepEqual(filter, {
      selectedServiceIds: serviceId,
      status: 'approved',
      publicationStatus: 'published',
    });
    return {
      select: () => ({
        lean: async () => [{ providerUserId }],
      }),
    };
  };
  const legacyResponse = await invoke(createBooking, {
    user: { id: customerId, role: 'customer' },
    body: {
      serviceId,
      date,
      timeSlot: '10:00',
      location: { street: '1 Main Road', area: 'Central', city: 'Hyderabad', pincode: '500001' },
      customerDetails: { fullName: 'Customer One', phone: '9876543210', email: 'customer@example.test' },
    },
  });
  assert.equal(legacyResponse.statusCode, 201);
  assert.deepEqual(legacyResponse.body.booking.eligibleProviderIds.map(String), [providerProfileId]);
});
