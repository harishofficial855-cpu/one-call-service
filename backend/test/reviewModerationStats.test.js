import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import Provider from '../models/Provider.js';
import Review from '../models/Review.js';
import Service from '../models/Service.js';
import reviewRoutes from '../routes/reviewRoutes.js';
import { signJwtToken } from '../utils/jwt.js';

test('review moderation refreshes ratings and excludes hidden reviews from aggregates', async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originals = {
    findByIdAndUpdate: Review.findByIdAndUpdate,
    aggregate: Review.aggregate,
    serviceUpdate: Service.findByIdAndUpdate,
    providerUpdate: Provider.findByIdAndUpdate,
  };
  const review = {
    _id: '507f1f77bcf86cd799439014',
    serviceId: '507f1f77bcf86cd799439012',
    providerId: '507f1f77bcf86cd799439013',
  };
  const aggregatePipelines = [];
  const serviceUpdates = [];
  const providerUpdates = [];
  let approved = false;

  Review.findByIdAndUpdate = async (_id, update) => {
    approved = update.isApproved;
    return { ...review, isApproved: approved };
  };
  Review.aggregate = async (pipeline) => {
    aggregatePipelines.push(pipeline);
    return [];
  };
  Service.findByIdAndUpdate = async (id, update) => serviceUpdates.push({ id, update });
  Provider.findByIdAndUpdate = async (id, update) => providerUpdates.push({ id, update });
  process.env.JWT_SECRET = 'review-moderation-test-secret';

  const app = express();
  app.use(express.json());
  app.use('/api/reviews', reviewRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    const token = signJwtToken({ id: '507f1f77bcf86cd799439011', role: 'admin' });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/reviews/${review._id}`;
    const headers = { Authorization: `Bearer ${token}` };

    const hiddenResponse = await fetch(baseUrl, { method: 'DELETE', headers });
    assert.equal(hiddenResponse.status, 200);
    assert.equal(approved, false);
    assert.equal(aggregatePipelines.length, 2);
    assert.deepEqual(aggregatePipelines[0][0].$match.isApproved, { $ne: false });
    assert.deepEqual(aggregatePipelines[1][0].$match.isApproved, { $ne: false });
    assert.equal(serviceUpdates.length, 1);
    assert.equal(providerUpdates.length, 1);

    const approvedResponse = await fetch(`${baseUrl}/approve`, { method: 'PUT', headers });
    assert.equal(approvedResponse.status, 200);
    assert.equal(approved, true);
    assert.equal(aggregatePipelines.length, 4);
    assert.equal(serviceUpdates.length, 2);
    assert.equal(providerUpdates.length, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Review.findByIdAndUpdate = originals.findByIdAndUpdate;
    Review.aggregate = originals.aggregate;
    Service.findByIdAndUpdate = originals.serviceUpdate;
    Provider.findByIdAndUpdate = originals.providerUpdate;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
