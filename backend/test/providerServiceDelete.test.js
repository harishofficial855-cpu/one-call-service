import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Service from '../models/Service.js';
import User from '../models/User.js';
import { deleteProviderService } from '../controllers/serviceManagementController.js';

const invoke = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(statusCode) { this.statusCode = statusCode; return this; },
    json(body) { resolve({ statusCode: this.statusCode, body }); },
  };
  handler(req, res, reject);
});

test('provider service deletion archives the owned service without deleting its image or record', async (t) => {
  const originalUserFindById = User.findById;
  const originalServiceFindOneAndUpdate = Service.findOneAndUpdate;
  t.after(() => {
    User.findById = originalUserFindById;
    Service.findOneAndUpdate = originalServiceFindOneAndUpdate;
  });

  const providerId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const image = '/api/media/file/507f1f77bcf86cd799439011';
  let observedFilter;
  let observedUpdate;
  User.findById = () => ({
    select: () => ({ lean: async () => ({ role: 'provider', isActive: true, approvalStatus: 'Approved' }) }),
  });
  Service.findOneAndUpdate = async (filter, update) => {
    observedFilter = filter;
    observedUpdate = update;
    return { _id: serviceId, image, isActive: false, isDeleted: true, deletedAt: new Date() };
  };

  const result = await invoke(deleteProviderService, {
    user: { id: String(providerId), role: 'provider' },
    params: { id: String(serviceId) },
  });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.service.image, image);
  assert.equal(result.body.service.isDeleted, true);
  assert.equal(String(observedFilter.createdBy), String(providerId));
  assert.equal(observedUpdate.$set.isActive, false);
  assert.equal(observedUpdate.$set.isDeleted, true);
  assert.ok(observedUpdate.$set.archivedAt);
  assert.ok(observedUpdate.$set.deletedAt);
});
