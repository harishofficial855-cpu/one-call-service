import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import ProviderServiceVerificationAudit from '../models/ProviderServiceVerificationAudit.js';
import ServiceAdminAudit from '../models/ServiceAdminAudit.js';

const verifyAppendOnlyAuditModel = async (Model, fields, errorMessage) => {
  const originalInsertOne = Model.collection.insertOne;
  Model.collection.insertOne = async (document) => ({
    acknowledged: true,
    insertedId: document._id,
  });

  try {
    const audit = new Model(fields);
    await audit.save();
    assert.equal(audit.isNew, false);

    audit.newStatus = 'modified';
    await assert.rejects(audit.save(), new RegExp(errorMessage));
  } finally {
    Model.collection.insertOne = originalInsertOne;
  }
};

test('service admin audit save hook supports Mongoose 9 and remains append-only', async () => {
  await verifyAppendOnlyAuditModel(
    ServiceAdminAudit,
    {
      eventId: 'service-audit-hook-test',
      serviceId: new mongoose.Types.ObjectId(),
      adminId: 'test-admin',
      action: 'updated',
      after: { name: 'Existing service' },
    },
    'Service admin audit records are append-only'
  );
});

test('provider verification audit save hook supports Mongoose 9 and remains append-only', async () => {
  await verifyAppendOnlyAuditModel(
    ProviderServiceVerificationAudit,
    {
      eventId: 'provider-verification-audit-hook-test',
      verificationId: new mongoose.Types.ObjectId(),
      providerUserId: new mongoose.Types.ObjectId(),
      adminId: 'test-admin',
      action: 'created',
      newStatus: 'draft',
      newRevision: 1,
    },
    'Provider verification audit records are append-only'
  );
});
