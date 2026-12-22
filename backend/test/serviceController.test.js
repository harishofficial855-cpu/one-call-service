import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Service from '../models/Service.js';
import ServiceAdminAudit from '../models/ServiceAdminAudit.js';
import { createAdminService } from '../controllers/serviceManagementController.js';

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
