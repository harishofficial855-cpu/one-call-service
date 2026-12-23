import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import Provider from '../models/Provider.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import ProviderServiceVerificationAudit from '../models/ProviderServiceVerificationAudit.js';
import Service from '../models/Service.js';
import User from '../models/User.js';
import {
  validateVerificationServiceIds,
  createVerificationDraft,
  approveVerification,
  rejectVerification,
  revokeVerification,
} from '../services/providerVerificationService.js';

const queryFor = (value) => ({
  session() { return this; },
  lean: async () => value,
  then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
});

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
    [...hooks._pres.values()].flat().some(({ name }) => ['findOneAndUpdate', 'updateOne', 'deleteOne'].includes(name)),
    false
  );
});

test('verification rejects duplicate and missing service selections', async () => {
  const serviceId = '507f1f77bcf86cd799439020';
  await assert.rejects(
    validateVerificationServiceIds('507f1f77bcf86cd799439022', [serviceId, serviceId]),
    /Duplicate service selections/
  );
  await assert.rejects(
    validateVerificationServiceIds('507f1f77bcf86cd799439022', []),
    /Select at least one service/
  );
});

test('verification draft validates the original provider account and profile link', async () => {
  const providerUserId = '507f1f77bcf86cd799439022';
  const providerProfileId = '507f1f77bcf86cd799439023';
  const serviceId = '507f1f77bcf86cd799439020';
  const originals = {
    userFindOne: User.findOne,
    providerFindOne: Provider.findOne,
    serviceFind: Service.find,
    verificationFindOne: ProviderServiceVerification.findOne,
    verificationCreate: ProviderServiceVerification.create,
    auditCreate: ProviderServiceVerificationAudit.create,
  };
  User.findOne = () => queryFor({ _id: providerUserId, role: 'provider' });
  Provider.findOne = () => queryFor({ _id: providerProfileId, userId: providerUserId });
  Service.find = () => ({ lean: async () => [{ _id: serviceId, createdBy: providerUserId }] });
  ProviderServiceVerification.findOne = () => queryFor(null);
  ProviderServiceVerification.create = async (value) => value;
  ProviderServiceVerificationAudit.create = async () => {};
  try {
    const result = await createVerificationDraft({
      providerUserId,
      providerProfileId,
      selectedServiceIds: [serviceId],
      adminId: 'admin',
    });
    assert.equal(result.providerProfileId, providerProfileId);
    assert.deepEqual(result.selectedServiceIds, [serviceId]);
  } finally {
    User.findOne = originals.userFindOne;
    Provider.findOne = originals.providerFindOne;
    Service.find = originals.serviceFind;
    ProviderServiceVerification.findOne = originals.verificationFindOne;
    ProviderServiceVerification.create = originals.verificationCreate;
    ProviderServiceVerificationAudit.create = originals.auditCreate;
  }
});

test('verification draft rejects a profile linked to a different provider user', async () => {
  const originals = {
    userFindOne: User.findOne,
    providerFindOne: Provider.findOne,
  };
  User.findOne = () => queryFor({ _id: '507f1f77bcf86cd799439022', role: 'provider' });
  Provider.findOne = () => queryFor(null);
  try {
    await assert.rejects(
      createVerificationDraft({
        providerUserId: '507f1f77bcf86cd799439022',
        providerProfileId: '507f1f77bcf86cd799439023',
        selectedServiceIds: ['507f1f77bcf86cd799439020'],
        adminId: 'admin',
      }),
      /does not belong to the original provider user/
    );
  } finally {
    User.findOne = originals.userFindOne;
    Provider.findOne = originals.providerFindOne;
  }
});

test('approval refuses to publish when the original provider user is missing', async () => {
  const providerUserId = '507f1f77bcf86cd799439022';
  const verificationId = '507f1f77bcf86cd799439021';
  const verification = {
    _id: verificationId,
    providerUserId,
    selectedServiceIds: ['507f1f77bcf86cd799439020'],
    revision: 1,
  };
  const originals = {
    startSession: mongoose.startSession,
    verificationFindOne: ProviderServiceVerification.findOne,
    userFindOne: User.findOne,
  };
  mongoose.startSession = async () => ({
    async withTransaction(callback) { return callback(); },
    async endSession() {},
  });
  ProviderServiceVerification.findOne = () => queryFor(verification);
  User.findOne = () => queryFor(null);
  try {
    await assert.rejects(
      approveVerification({
        verificationId,
        providerUserId,
        revision: 1,
        evidenceType: 'provider_confirmation',
        evidenceReference: 'provider-confirmed-registration',
        adminId: 'admin',
      }),
      /Original provider user was not found/
    );
  } finally {
    mongoose.startSession = originals.startSession;
    ProviderServiceVerification.findOne = originals.verificationFindOne;
    User.findOne = originals.userFindOne;
  }
});

test('approval refuses to publish when the provider profile belongs to another user', async () => {
  const providerUserId = '507f1f77bcf86cd799439022';
  const verification = {
    _id: '507f1f77bcf86cd799439021',
    providerUserId,
    providerProfileId: '507f1f77bcf86cd799439023',
    selectedServiceIds: ['507f1f77bcf86cd799439020'],
    revision: 1,
  };
  const originals = {
    startSession: mongoose.startSession,
    verificationFindOne: ProviderServiceVerification.findOne,
    userFindOne: User.findOne,
    providerFindOne: Provider.findOne,
  };
  mongoose.startSession = async () => ({
    async withTransaction(callback) { return callback(); },
    async endSession() {},
  });
  ProviderServiceVerification.findOne = () => queryFor(verification);
  User.findOne = () => queryFor({ _id: providerUserId, role: 'provider' });
  Provider.findOne = () => queryFor(null);
  try {
    await assert.rejects(
      approveVerification({
        verificationId: verification._id,
        providerUserId,
        revision: 1,
        evidenceType: 'provider_confirmation',
        evidenceReference: 'provider-confirmed-registration',
        adminId: 'admin',
      }),
      /does not belong to the original provider user/
    );
  } finally {
    mongoose.startSession = originals.startSession;
    ProviderServiceVerification.findOne = originals.verificationFindOne;
    User.findOne = originals.userFindOne;
    Provider.findOne = originals.providerFindOne;
  }
});

test('provider-owned pending registration services can be mapped without becoming public', async () => {
  const providerUserId = '507f1f77bcf86cd799439022';
  const serviceId = '507f1f77bcf86cd799439020';
  const originalFind = Service.find;
  Service.find = () => ({
    lean: async () => [{
      _id: serviceId,
      createdBy: providerUserId,
      approvalStatus: 'Pending',
      isActive: false,
    }],
  });
  try {
    const result = await validateVerificationServiceIds(providerUserId, [serviceId]);
    assert.equal(result.manualEvidenceRequired, false);
    assert.deepEqual(result.uniqueIds, [serviceId]);
  } finally {
    Service.find = originalFind;
  }
});

test('manual mapping accepts only public services and requires evidence', async () => {
  const providerUserId = '507f1f77bcf86cd799439022';
  const serviceId = '507f1f77bcf86cd799439020';
  const originals = {
    serviceFind: Service.find,
    userFindOne: User.findOne,
    verificationFindOne: ProviderServiceVerification.findOne,
  };
  let service = {
    _id: serviceId,
    isActive: true,
    approvalStatus: 'Approved',
  };
  Service.find = () => ({ lean: async () => [service] });
  User.findOne = () => queryFor({ _id: providerUserId, role: 'provider' });
  ProviderServiceVerification.findOne = () => queryFor(null);
  try {
    const result = await validateVerificationServiceIds(providerUserId, [serviceId]);
    assert.equal(result.manualEvidenceRequired, true);
    await assert.rejects(
      createVerificationDraft({
        providerUserId,
        selectedServiceIds: [serviceId],
        adminId: 'admin',
      }),
      /Evidence type and reference are required for manual verification/
    );
    service = { ...service, isActive: false };
    await assert.rejects(
      validateVerificationServiceIds(providerUserId, [serviceId]),
      /must already be public/
    );
  } finally {
    Service.find = originals.serviceFind;
    User.findOne = originals.userFindOne;
    ProviderServiceVerification.findOne = originals.verificationFindOne;
  }
});

test('verification cannot map a service owned by another provider', async () => {
  const providerUserId = '507f1f77bcf86cd799439022';
  const serviceId = '507f1f77bcf86cd799439020';
  const originalFind = Service.find;
  Service.find = () => ({
    lean: async () => [{
      _id: serviceId,
      createdBy: '507f1f77bcf86cd799439024',
      isActive: true,
      approvalStatus: 'Approved',
    }],
  });
  try {
    await assert.rejects(
      validateVerificationServiceIds(providerUserId, [serviceId]),
      /owned by another provider/
    );
  } finally {
    Service.find = originalFind;
  }
});

const runVerificationAction = async ({ action, currentStatus, publicationStatus }) => {
  const providerUserId = '507f1f77bcf86cd799439022';
  const verificationId = '507f1f77bcf86cd799439021';
  const serviceId = '507f1f77bcf86cd799439020';
  const verification = {
    _id: verificationId,
    providerUserId,
    selectedServiceIds: [serviceId],
    primaryServiceId: serviceId,
    status: currentStatus,
    publicationStatus,
    revision: 1,
  };
  const originals = {
    startSession: mongoose.startSession,
    verificationFindOne: ProviderServiceVerification.findOne,
    verificationFindOneAndUpdate: ProviderServiceVerification.findOneAndUpdate,
    auditCreate: ProviderServiceVerificationAudit.create,
    serviceFind: Service.find,
    userFindOne: User.findOne,
  };
  let savedUpdate;
  let auditEvent;
  mongoose.startSession = async () => ({
    async withTransaction(callback) { return callback(); },
    async endSession() {},
  });
  ProviderServiceVerification.findOne = () => queryFor(verification);
  ProviderServiceVerification.findOneAndUpdate = async (_filter, update) => {
    savedUpdate = update.$set;
    return { ...verification, ...savedUpdate };
  };
  ProviderServiceVerificationAudit.create = async (records) => {
    auditEvent = records[0];
  };
  Service.find = () => ({
    session() { return this; },
    lean: async () => [{
      _id: serviceId,
      createdBy: providerUserId,
      approvalStatus: 'Pending',
      isActive: false,
    }],
  });
  User.findOne = () => ({
    session() { return this; },
    lean: async () => ({ _id: providerUserId, role: 'provider' }),
  });
  try {
    const result = await action({
      verificationId,
      providerUserId,
      revision: 1,
      evidenceType: 'registration_record',
      evidenceReference: 'admin-reviewed-existing-registration',
      evidenceNotes: 'Original registration details checked',
      adminId: 'admin',
    });
    return { result, savedUpdate, auditEvent };
  } finally {
    mongoose.startSession = originals.startSession;
    ProviderServiceVerification.findOne = originals.verificationFindOne;
    ProviderServiceVerification.findOneAndUpdate = originals.verificationFindOneAndUpdate;
    ProviderServiceVerificationAudit.create = originals.auditCreate;
    Service.find = originals.serviceFind;
    User.findOne = originals.userFindOne;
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
    async withTransaction(callback) { return callback(); },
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
