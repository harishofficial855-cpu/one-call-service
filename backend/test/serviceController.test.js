import test from 'node:test';
import assert from 'node:assert/strict';
import Service from '../models/Service.js';
import { createService, deleteService, updateService } from '../controllers/serviceController.js';

const invoke = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(statusCode) { this.statusCode = statusCode; return this; },
    json(body) { resolve({ statusCode: this.statusCode, body }); return this; },
  };
  handler(req, res, reject);
});

test('admin service creation does not store the environment admin ID as an ObjectId', async () => {
  const originalCreate = Service.create;
  let createdService;
  Service.create = async (attributes) => {
    createdService = attributes;
    return attributes;
  };

  try {
    const response = await invoke(createService, {
      body: { name: 'Admin service', category: 'Plumber' },
      user: { id: 'environment-admin', role: 'admin' },
    });

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.success, true);
    assert.equal(createdService.createdBy, null);
  } finally {
    Service.create = originalCreate;
  }
});

test('admin can save a provider-owned work without changing its owner', async (t) => {
  const originalUpdate = Service.findByIdAndUpdate;
  t.after(() => { Service.findByIdAndUpdate = originalUpdate; });
  const id = '507f1f77bcf86cd799439011';
  let observed;
  Service.findByIdAndUpdate = async (...args) => {
    observed = args;
    return { _id: id, name: 'Fan repair', basePrice: 349, createdBy: 'provider-user' };
  };

  const response = await invoke(updateService, {
    params: { id },
    body: { name: 'Fan repair', basePrice: '349', createdBy: 'attacker' },
    user: { id: 'admin-user', role: 'admin' },
  });

  assert.equal(response.statusCode, 400);
  assert.equal(observed, undefined);
  const saved = await invoke(updateService, {
    params: { id },
    body: { name: 'Fan repair', basePrice: '349' },
    user: { id: 'admin-user', role: 'admin' },
  });
  assert.equal(saved.statusCode, 200);
  assert.deepEqual(observed[0], id);
  assert.deepEqual(observed[1], { $set: { name: 'Fan repair', basePrice: 349 } });
  assert.equal(observed[2].runValidators, true);
  assert.equal(saved.body.service.createdBy, 'provider-user');
});

test('admin delete archives a service instead of breaking historical booking references', async (t) => {
  const originalUpdate = Service.findByIdAndUpdate;
  t.after(() => { Service.findByIdAndUpdate = originalUpdate; });
  let observed;
  Service.findByIdAndUpdate = async (...args) => {
    observed = args;
    return { _id: args[0] };
  };

  const response = await invoke(deleteService, {
    params: { id: '507f1f77bcf86cd799439011' },
    user: { id: 'admin-user', role: 'admin' },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(observed[1].$set, {
    isActive: false,
    isDeleted: true,
    archivedAt: observed[1].$set.archivedAt,
  });
  assert.ok(observed[1].$set.archivedAt instanceof Date);
});
