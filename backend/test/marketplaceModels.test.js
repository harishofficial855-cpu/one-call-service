import test from 'node:test';
import assert from 'node:assert/strict';
import Commission from '../models/Commission.js';
import ProviderAvailability from '../models/ProviderAvailability.js';
import ProviderBlockedSlot from '../models/ProviderBlockedSlot.js';
import ProviderSlotLock from '../models/ProviderSlotLock.js';
import Service from '../models/Service.js';
import ServiceCategory from '../models/ServiceCategory.js';
import MembershipPlan from '../models/MembershipPlan.js';
import Subscription from '../models/Subscription.js';

test('availability and blocked-slot models enforce provider references and slot uniqueness', () => {
  const availability = new ProviderAvailability({
    providerId: '507f1f77bcf86cd799439011',
    timezone: 'Asia/Kolkata',
    durationMinutes: 45,
    slotIntervalMinutes: 30,
    schedule: { sunday: { available: true, start: '09:00', end: '18:00' } },
  });
  assert.equal(availability.validateSync(), undefined);
  assert.equal(availability.timezone, 'Asia/Kolkata');

  const blockedSlotIndex = ProviderBlockedSlot.schema.indexes().find(([, options]) => options.name === 'unique_provider_blocked_slot');
  const reservationIndex = ProviderSlotLock.schema.indexes().find(([, options]) => options.name === 'unique_provider_booking_time_bucket');
  assert.equal(blockedSlotIndex[1].unique, true);
  assert.equal(reservationIndex[1].unique, true);
});

test('service pricing and unique commission ledger validate marketplace accounting', () => {
  const service = new Service({
    name: 'Fan repair',
    category: 'Electrical Services',
    basePrice: 149,
    priceType: 'Starting',
    durationMinutes: 45,
  });
  assert.equal(service.validateSync(), undefined);

  const commission = new Commission({
    bookingId: '507f1f77bcf86cd799439011',
    providerId: '507f1f77bcf86cd799439012',
    customerId: '507f1f77bcf86cd799439013',
    bookingAmount: 1000,
    commissionRate: 10,
    platformCommission: 100,
    providerEarnings: 900,
  });
  assert.equal(commission.validateSync(), undefined);
  commission.set('settlementStatus', 'Pending');
  assert.equal(commission.validateSync(), undefined);
  assert.equal(Commission.schema.indexes().some(([, options]) => options.unique), true);

  const category = new ServiceCategory({ name: 'Electrical Services', slug: 'electrical-services' });
  assert.equal(category.validateSync(), undefined);
  assert.equal(ServiceCategory.schema.indexes().some(([, options]) => options.name === 'unique_service_category_slug' && options.unique), true);
});

test('membership purchase snapshots duration and bounded discount usage', () => {
  const plan = new MembershipPlan({
    name: 'Home Care Plus',
    price: 499,
    durationDays: 90,
    discountPercent: 10,
    maxDiscount: 250,
    maxDiscountUses: 5,
    benefits: ['Eligible service discounts'],
  });
  assert.equal(plan.validateSync(), undefined);

  const subscription = new Subscription({
    userId: '507f1f77bcf86cd799439011',
    planId: '507f1f77bcf86cd799439012',
    planName: plan.name,
    price: plan.price,
    durationDays: plan.durationDays,
    discountPercent: plan.discountPercent,
    maxDiscount: plan.maxDiscount,
    maxDiscountUses: plan.maxDiscountUses,
    status: 'Pending',
    paymentStatus: 'Pending',
    isActive: false,
    startDate: null,
    endDate: null,
  });
  assert.equal(subscription.validateSync(), undefined);
  assert.equal(subscription.durationDays, 90);
  assert.equal(subscription.maxDiscountUses, 5);
  assert.equal(new Subscription({ ...subscription.toObject(), durationDays: 0 }).validateSync().errors.durationDays.kind, 'min');
});
