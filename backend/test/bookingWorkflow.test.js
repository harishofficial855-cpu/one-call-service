import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Booking from '../models/Booking.js';
import Review from '../models/Review.js';
import bookingRoutes from '../routes/bookingRoutes.js';
import paymentRoutes from '../routes/paymentRoutes.js';
import providerRoutes from '../routes/providerRoutes.js';
import reviewRoutes from '../routes/reviewRoutes.js';
import { signJwtToken } from '../utils/jwt.js';

test('booking and review routes enforce portal roles and input validation', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'booking-workflow-test-secret';
  const app = express();
  app.use(express.json());
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/providers', providerRoutes);
  app.use('/api/reviews', reviewRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
    const tokenFor = (id, role) => signJwtToken({ id, role });
    const send = (path, method, role, body) => fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(role ? { Authorization: `Bearer ${tokenFor(`${role}-1`, role)}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    assert.equal((await send('/bookings', 'POST')).status, 401);
    assert.equal((await send('/bookings', 'POST', 'provider', {})).status, 403);
    assert.equal((await send('/bookings', 'POST', 'customer', {})).status, 400);
    assert.equal((await send('/bookings/507f1f77bcf86cd799439011/status', 'PUT', 'customer', { status: 'Completed' })).status, 403);
    assert.equal((await send('/reviews', 'POST', 'provider', {})).status, 403);
    assert.equal((await send('/payments', 'POST', 'customer', {
      bookingId: '507f1f77bcf86cd799439011',
      amount: 1,
      paymentMethod: 'Online Payment',
      transactionId: 'fake-client-transaction',
    })).status, 503);
    assert.equal((await send('/providers/bookings/accept', 'POST', 'provider', { bookingId: 'invalid' })).status, 400);
    assert.equal((await send('/providers/bookings/507f1f77bcf86cd799439011/status', 'PUT', 'provider', { status: 'Not a status' })).status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test('booking and review schemas enforce unique active slots and one review per booking', () => {
  const bookingIndexes = Booking.schema.indexes().map(([fields, options]) => ({ fields, options }));
  const customerSlotIndex = bookingIndexes.find(({ options }) => options.name === 'unique_active_customer_service_slot');
  const providerSlotIndex = bookingIndexes.find(({ options }) => options.name === 'unique_reserved_provider_slot');
  const reviewIndex = Review.schema.indexes().find(([, options]) => options.name === 'one_review_per_booking');

  assert.equal(customerSlotIndex.options.unique, true);
  assert.deepEqual(customerSlotIndex.options.partialFilterExpression, { activeSlot: true });
  assert.equal(providerSlotIndex.options.unique, true);
  assert.deepEqual(providerSlotIndex.options.partialFilterExpression, { slotReserved: true });
  assert.equal(reviewIndex[1].unique, true);
});
