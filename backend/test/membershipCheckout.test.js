import test from 'node:test';
import assert from 'node:assert/strict';
import MembershipPlan from '../models/MembershipPlan.js';
import Notification from '../models/Notification.js';
import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import { purchaseMembership } from '../controllers/membershipController.js';

const invoke = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(statusCode) { this.statusCode = statusCode; return this; },
    json(body) { resolve({ statusCode: this.statusCode, body }); return this; },
  };
  handler(req, res, reject);
});

test('paid membership plans cannot create a subscription without a checkout gateway', async (t) => {
  const originals = [
    [MembershipPlan, 'findOne', MembershipPlan.findOne],
    [Subscription, 'create', Subscription.create],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const planId = '507f1f77bcf86cd799439011';
  MembershipPlan.findOne = async () => ({ _id: planId, isActive: true, price: 99 });
  let subscriptionCreates = 0;
  Subscription.create = async () => { subscriptionCreates += 1; };

  const response = await invoke(purchaseMembership, {
    params: { planId },
    user: { id: '507f1f77bcf86cd799439012' },
  });

  assert.equal(response.statusCode, 503);
  assert.match(response.body.message, /checkout is currently unavailable/i);
  assert.equal(subscriptionCreates, 0);
});

test('free membership plans remain activatable without payment', async (t) => {
  const originals = [
    [MembershipPlan, 'findOne', MembershipPlan.findOne],
    [Subscription, 'create', Subscription.create],
    [User, 'findById', User.findById],
    [Notification, 'insertMany', Notification.insertMany],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const planId = '507f1f77bcf86cd799439021';
  MembershipPlan.findOne = async () => ({
    _id: planId,
    isActive: true,
    name: 'Free plan',
    price: 0,
    durationDays: 30,
    benefits: [],
    discountPercent: 0,
    maxDiscount: null,
    maxDiscountUses: 0,
  });
  User.findById = () => ({ select: async () => ({ phone: '9876543210' }) });
  let created;
  Subscription.create = async (subscription) => {
    created = { ...subscription, _id: 'subscription-id' };
    return created;
  };
  let notifications = [];
  Notification.insertMany = async (entries) => {
    notifications = entries;
    return [];
  };

  const response = await invoke(purchaseMembership, {
    params: { planId },
    user: { id: '507f1f77bcf86cd799439022' },
  });

  assert.equal(response.statusCode, 201);
  assert.equal(created.status, 'Active');
  assert.equal(created.paymentStatus, 'Paid');
  assert.equal(created.isActive, true);
  assert.equal(notifications.length, 1);
});
