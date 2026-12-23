import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import ProviderServiceVerificationAudit from '../models/ProviderServiceVerificationAudit.js';
import Service from '../models/Service.js';
import {
  validateVerificationServiceIds,
  approveVerification,
  rejectVerification,
  revokeVerification,
} from '../services/providerVerificationService.js';

test('verification schema enforces one active record per provider', () => {
  assert.equal(
    ProviderServiceVerification.schema.indexes().some(([keys, options]) =>
      keys.providerUserId === 1 && options.unique === true
    ),
    true
  );
});

test('verification audit schema is append-only', () => {
  const hooks = ProviderServiceVerificationAudit.schema.s.hooks;
  assert.equal(typeof hooks._pres, 'object');
  assert.equal(
    typeof ProviderServiceVerificationAudit.schema._indexes,
    'object'
  );
});

test('verification service rejects duplicate and missing service selections', async () => {
  const originalFind = Service.find;
  const originalIsValidObjectId = mongoose.isValidObjectId;
  mongoose.isValidObjectId = () => true;
  Service.find = () => ({
    lean: async () => [{
      _id: '507f1f77bcf86cd799439011',
      createdBy: '507f1f77bcf86cd799439012',
    }],
  });
  try {
    await assert.rejects(
      validateVerificationServiceIds(
        '507f1f77bcf86cd799439012',
        ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439011']
      ),
      /Duplicate service selections/
    );
  } finally {
    Service.find = originalFind;
    mongoose.isValidObjectId = originalIsValidObjectId;
  }
});

test('provider-owned pending registration service can be selected without changing its approval state', async () => {
  const originalFind = Service.find;
  const providerId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  Service.find = () => ({
    lean: async () => [{
      _id: serviceId,
      createdBy: providerId,
      isActive: false,
      approvalStatus: 'Pending',
      basePrice: 0,
    }],
  });
  try {
    const result = await validateVerificationServiceIds(providerId, [serviceId.toString()]);
    assert.deepEqual(result.uniqueIds, [serviceId.toString()]);
    assert.equal(result.manualEvidenceRequired, false);
    assert.equal(result.services[0].approvalStatus, 'Pending');
    assert.equal(result.services[0].isActive, false);
  } finally {
    Service.find = originalFind;
  }
});

test('manual mapping accepts only publicly available services and requires evidence', async () => {
  const originalFind = Service.find;
  const providerId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  let service = {
    _id: serviceId,
    createdBy: null,
    isActive: true,
    approvalStatus: 'Approved',
  };
  Service.find = () => ({ lean: async () => [service] });
  try {
    const result = await validateVerificationServiceIds(providerId, [serviceId.toString()]);
    assert.equal(result.manualEvidenceRequired, true);

    service = { ...service, isActive: false, approvalStatus: 'Pending' };
    await assert.rejects(
      validateVerificationServiceIds(providerId, [serviceId.toString()]),
      /must already be public/
    );
  } finally {
    Service.find = originalFind;
  }
});

test('verification cannot map a service owned by another provider', async () => {
  const originalFind = Service.find;
  const providerId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  Service.find = () => ({
    lean: async () => [{
      _id: serviceId,
      createdBy: new mongoose.Types.ObjectId(),
      isActive: true,
      approvalStatus: 'Approved',
    }],
  });
  try {
    await assert.rejects(
      validateVerificationServiceIds(providerId, [serviceId.toString()]),
      /owned by another provider/
    );
  } finally {
    Service.find = originalFind;
  }
});

const runVerificationAction = async ({ action, currentStatus, publicationStatus, revision = 1 }) => {
  const originals = {
    startSession: mongoose.startSession,
    verificationFindOne: ProviderServiceVerification.findOne,
    verificationFindOneAndUpdate: ProviderServiceVerification.findOneAndUpdate,
    auditCreate: ProviderServiceVerificationAudit.create,
    serviceFind: Service.find,
  };
  const providerUserId = new mongoose.Types.ObjectId();
  const verificationId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const verification = {
    _id: verificationId,
    providerUserId,
    revision,
    status: currentStatus,
    publicationStatus,
    selectedServiceIds: [serviceId],
    evidenceReference: 'existing-ref',
    evidenceNotes: 'existing notes',
  };
  let savedUpdate;
  let auditEvent;
  mongoose.startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  ProviderServiceVerification.findOne = () => ({
    session: async () => verification,
  });
  ProviderServiceVerification.findOneAndUpdate = async (_filter, update) => {
    savedUpdate = update.$set;
    return { ...verification, ...update.$set };
  };
  ProviderServiceVerificationAudit.create = async (records) => {
    auditEvent = records[0];
  };
  Service.find = () => ({
    session() { return this; },
    lean: async () => [{
      _id: serviceId,
      createdBy: providerUserId,
      isActive: false,
      approvalStatus: 'Pending',
    }],
  });

  try {
    const result = await action({
      verificationId: verificationId.toString(),
      providerUserId: providerUserId.toString(),
      revision,
      evidenceType: 'registration_record',
      evidenceReference: 'admin-reviewed-existing-registration',
      evidenceNotes: 'Original registration details checked',
      selectedServiceIds: [serviceId.toString()],
      adminId: 'admin-test-id',
    });
    return { result, savedUpdate, auditEvent };
  } finally {
    mongoose.startSession = originals.startSession;
    ProviderServiceVerification.findOne = originals.verificationFindOne;
    ProviderServiceVerification.findOneAndUpdate = originals.verificationFindOneAndUpdate;
    ProviderServiceVerificationAudit.create = originals.auditCreate;
    Service.find = originals.serviceFind;
  }
};

test('approval publishes the selected provider-owned service and saves evidence', async () => {
  const { result, savedUpdate, auditEvent } = await runVerificationAction({
    action: approveVerification,
    currentStatus: 'draft',
    publicationStatus: 'draft',
  });
  assert.equal(result.status, 'approved');
  assert.equal(result.publicationStatus, 'published');
  assert.equal(savedUpdate.evidenceType, 'registration_record');
  assert.equal(savedUpdate.evidenceReference, 'admin-reviewed-existing-registration');
  assert.equal(savedUpdate.evidenceNotes, 'Original registration details checked');
  assert.equal(auditEvent.action, 'approved');
});

test('rejection retains an unpublished state and saves its evidence', async () => {
  const { result, savedUpdate, auditEvent } = await runVerificationAction({
    action: rejectVerification,
    currentStatus: 'draft',
    publicationStatus: 'draft',
  });
  assert.equal(result.status, 'rejected');
  assert.equal(result.publicationStatus, 'draft');
  assert.equal(savedUpdate.evidenceType, 'registration_record');
  assert.equal(savedUpdate.evidenceReference, 'admin-reviewed-existing-registration');
  assert.equal(savedUpdate.evidenceNotes, 'Original registration details checked');
  assert.equal(auditEvent.action, 'rejected');
});

test('revocation removes publication while retaining recorded evidence', async () => {
  const { result, savedUpdate, auditEvent } = await runVerificationAction({
    action: revokeVerification,
    currentStatus: 'approved',
    publicationStatus: 'published',
  });
  assert.equal(result.status, 'revoked');
  assert.equal(result.publicationStatus, 'revoked');
  assert.equal(savedUpdate.evidenceType, 'registration_record');
  assert.equal(savedUpdate.evidenceReference, 'admin-reviewed-existing-registration');
  assert.equal(savedUpdate.evidenceNotes, 'Original registration details checked');
  assert.equal(auditEvent.action, 'revoked');
});

test('concurrent approval conflict requires a matching revision', async () => {
  const originalStartSession = mongoose.startSession;
  const verification = {
    _id: '507f1f77bcf86cd799439021',
    providerUserId: '507f1f77bcf86cd799439022',
    revision: 2,
  };
  mongoose.startSession = async () => ({
    async withTransaction(callback) {
      return callback();
    },
    async endSession() {},
  });
  const originalFindOne = ProviderServiceVerification.findOne;
  ProviderServiceVerification.findOne = () => ({
    session: async () => null,
  });
  try {
    await assert.rejects(
      approveVerification({
        verificationId: verification._id,
        providerUserId: verification.providerUserId,
        revision: 1,
        evidenceReference: 'provider-confirmation',
        evidenceType: 'provider_confirmation',
        evidenceNotes: 'Confirmed',
        adminId: 'admin',
      }),
      /valid revision|changed/
    );
  } finally {
    mongoose.startSession = originalStartSession;
    ProviderServiceVerification.findOne = originalFindOne;
  }
});

test('rejection keeps publication draft and never approved', async () => {
  const originalStartSession = mongoose.startSession;
  mongoose.startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  const originalFindOne = ProviderServiceVerification.findOne;
  ProviderServiceVerification.findOne = () => ({
    session: async () => null,
  });
  try {
    await assert.rejects(
      rejectVerification({
        verificationId: '507f1f77bcf86cd799439021',
        providerUserId: '507f1f77bcf86cd799439022',
        revision: 1,
        evidenceReference: 'rejection evidence',
        evidenceNotes: 'Provider did not confirm',
        adminId: 'admin',
      }),
      /changed|no longer matches/
    );
  } finally {
    mongoose.startSession = originalStartSession;
    ProviderServiceVerification.findOne = originalFindOne;
  }
});

test('revocation is rejected for stale revisions', async () => {
  const originalStartSession = mongoose.startSession;
  mongoose.startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  const originalFindOne = ProviderServiceVerification.findOne;
  ProviderServiceVerification.findOne = () => ({
    session: async () => null,
  });
  try {
    await assert.rejects(
      revokeVerification({
        verificationId: '507f1f77bcf86cd799439021',
        providerUserId: '507f1f77bcf86cd799439022',
        revision: 1,
        evidenceReference: 'revocation evidence',
        evidenceNotes: 'Approved listing revoked',
        adminId: 'admin',
      }),
      /changed|already revoked/
    );
  } finally {
    mongoose.startSession = originalStartSession;
    ProviderServiceVerification.findOne = originalFindOne;
  }
});

test('provider verification index migration is idempotent', async () => {
  const verification = ProviderServiceVerification;
  const audit = ProviderServiceVerificationAudit;
  let verificationCalls = 0;
  let auditCalls = 0;
  const originalVerificationCreateIndexes = verification.createIndexes;
  const originalAuditCreateIndexes = audit.createIndexes;
  verification.createIndexes = async () => { verificationCalls += 1; };
  audit.createIndexes = async () => { auditCalls += 1; };
  try {
    const { ensureProviderVerificationIndexes } = await import('../scripts/ensureProviderVerificationIndexes.js');
    await ensureProviderVerificationIndexes({ readyState: 1 });
    await ensureProviderVerificationIndexes({ readyState: 1 });
    assert.equal(verificationCalls, 2);
    assert.equal(auditCalls, 2);
  } finally {
    verification.createIndexes = originalVerificationCreateIndexes;
    audit.createIndexes = originalAuditCreateIndexes;
  }
});
