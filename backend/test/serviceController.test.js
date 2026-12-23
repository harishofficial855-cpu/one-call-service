import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Service from '../models/Service.js';
import { createService, deleteService, updateService } from '../controllers/serviceController.js';
import ServiceAdminAudit from '../models/ServiceAdminAudit.js';
import { createAdminService } from '../controllers/serviceManagementController.js';

const invoke = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(statusCode) { this.statusCode = statusCode; return this; },
    json(body) { resolve({ statusCode: this.statusCode, body }); return this; },
  };
  handler(req, res, reject);
});

test('admin service creation keeps the static admin ID out of provider ownership and writes an audit', async () => {
  const originals = {
    startSession: mongoose.startSession,
    serviceCreate: Service.create,
    auditCreate: ServiceAdminAudit.create,
  };
  let createdService;
  let auditEvent;
  mongoose.startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  Service.create = async (documents) => {
    createdService = documents[0];
    return [{ ...documents[0], _id: new mongoose.Types.ObjectId() }];
  };
  ServiceAdminAudit.create = async (documents) => {
    [auditEvent] = documents;
    return documents;
  };

  try {
    const response = await new Promise((resolve, reject) => {
      const res = {
        status(statusCode) { this.statusCode = statusCode; return this; },
        json(body) { resolve({ statusCode: this.statusCode, body }); return this; },
      };
      createAdminService(
        {
          body: { name: 'Admin service', category: 'Plumber', basePrice: 149 },
          user: { id: 'environment-admin', role: 'admin' },
        },
        res,
        reject
      );
    });

    assert.equal(response.statusCode, 201);
    assert.equal(createdService.createdBy, null);
    assert.equal(createdService.approvalStatus, 'Approved');
    assert.equal(auditEvent.adminId, 'environment-admin');
    assert.equal(auditEvent.action, 'created');
    assert.equal(String(auditEvent.serviceId), String(response.body.service._id));
  } finally {
    mongoose.startSession = originals.startSession;
    Service.create = originals.serviceCreate;
    ServiceAdminAudit.create = originals.auditCreate;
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
