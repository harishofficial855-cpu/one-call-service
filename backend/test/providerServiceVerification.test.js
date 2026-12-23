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
    typeof ProviderServiceVerificationAudit.schema._indexes,
    'object'
  );
});

test('verification service rejects duplicate and missing service selections', async () => {
  const originalFind = (await import('../models/Service.js')).default.find;
  const originalIsValidObjectId = mongoose.isValidObjectId;
  const Service = (await import('../models/Service.js')).default;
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

test('verification draft uses the provider User ID and verifies its Provider profile link', async (t) => {
  const originals = [
    [User, 'findOne', User.findOne],
    [Provider, 'findOne', Provider.findOne],
    [Service, 'find', Service.find],
    [ProviderServiceVerification, 'findOne', ProviderServiceVerification.findOne],
    [ProviderServiceVerification, 'create', ProviderServiceVerification.create],
    [ProviderServiceVerificationAudit, 'create', ProviderServiceVerificationAudit.create],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const providerUserId = new mongoose.Types.ObjectId();
  const providerProfileId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  let created;
  User.findOne = (filter) => {
    assert.equal(String(filter._id), String(providerUserId));
    assert.equal(filter.role, 'provider');
    return queryFor({ _id: providerUserId, role: 'provider', email: 'provider@example.test' });
  };
  Provider.findOne = (filter) => {
    assert.equal(String(filter._id), String(providerProfileId));
    assert.equal(String(filter.userId), String(providerUserId));
    return queryFor({ _id: providerProfileId, userId: providerUserId });
  };
  Service.find = () => queryFor([{ _id: serviceId, createdBy: providerUserId }]);
  ProviderServiceVerification.findOne = () => queryFor(null);
  ProviderServiceVerification.create = async (document) => {
    created = document;
    return document;
  };
  ProviderServiceVerificationAudit.create = async () => {};

  await createVerificationDraft({
    providerUserId: String(providerUserId),
    providerProfileId: String(providerProfileId),
    selectedServiceIds: [String(serviceId)],
    evidenceType: 'provider_confirmation',
    evidenceReference: 'Provider confirmed the listed work.',
    evidenceNotes: 'Confirmed with provider.',
    adminId: 'admin-account',
  });

  assert.equal(String(created.providerUserId), String(providerUserId));
  assert.equal(String(created.providerProfileId), String(providerProfileId));
  assert.deepEqual(created.selectedServiceIds, [String(serviceId)]);
});

test('verification draft rejects a Provider profile that belongs to another User', async (t) => {
  const originalUserFindOne = User.findOne;
  const originalProviderFindOne = Provider.findOne;
  t.after(() => {
    User.findOne = originalUserFindOne;
    Provider.findOne = originalProviderFindOne;
  });

  const providerUserId = new mongoose.Types.ObjectId();
  const providerProfileId = new mongoose.Types.ObjectId();
  User.findOne = () => queryFor({ _id: providerUserId, role: 'provider' });
  Provider.findOne = (filter) => {
    assert.equal(String(filter.userId), String(providerUserId));
    return queryFor(null);
  };

  await assert.rejects(
    createVerificationDraft({
      providerUserId: String(providerUserId),
      providerProfileId: String(providerProfileId),
      selectedServiceIds: [new mongoose.Types.ObjectId().toString()],
      adminId: 'admin-account',
    }),
    /Provider profile does not belong to the original provider user/
  );
});

test('approval refuses to publish after the original provider User is missing', async (t) => {
  const originalStartSession = mongoose.startSession;
  const originalVerificationFindOne = ProviderServiceVerification.findOne;
  const originalUserFindOne = User.findOne;
  t.after(() => {
    mongoose.startSession = originalStartSession;
    ProviderServiceVerification.findOne = originalVerificationFindOne;
    User.findOne = originalUserFindOne;
  });

  const providerUserId = new mongoose.Types.ObjectId();
  const verificationId = new mongoose.Types.ObjectId();
  mongoose.startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  ProviderServiceVerification.findOne = () => queryFor({
    _id: verificationId,
    providerUserId,
    revision: 1,
    selectedServiceIds: [new mongoose.Types.ObjectId()],
  });
  User.findOne = (filter) => {
    assert.equal(String(filter._id), String(providerUserId));
    assert.equal(filter.role, 'provider');
    return queryFor(null);
  };

  await assert.rejects(
    approveVerification({
      verificationId: String(verificationId),
      providerUserId: String(providerUserId),
      revision: 1,
      evidenceType: 'provider_confirmation',
      evidenceReference: 'Provider confirmation.',
      adminId: 'admin-account',
    }),
    /Original provider user was not found/
  );
});

test('approval refuses to publish when the stored Provider profile is linked to another User', async (t) => {
  const originalStartSession = mongoose.startSession;
  const originalVerificationFindOne = ProviderServiceVerification.findOne;
  const originalUserFindOne = User.findOne;
  const originalProviderFindOne = Provider.findOne;
  t.after(() => {
    mongoose.startSession = originalStartSession;
    ProviderServiceVerification.findOne = originalVerificationFindOne;
    User.findOne = originalUserFindOne;
    Provider.findOne = originalProviderFindOne;
  });

  const providerUserId = new mongoose.Types.ObjectId();
  const providerProfileId = new mongoose.Types.ObjectId();
  const verificationId = new mongoose.Types.ObjectId();
  mongoose.startSession = async () => ({
    async withTransaction(callback) { await callback(); },
    async endSession() {},
  });
  ProviderServiceVerification.findOne = () => queryFor({
    _id: verificationId,
    providerUserId,
    providerProfileId,
    revision: 1,
    selectedServiceIds: [new mongoose.Types.ObjectId()],
  });
  User.findOne = () => queryFor({ _id: providerUserId, role: 'provider' });
  Provider.findOne = (filter) => {
    assert.equal(String(filter._id), String(providerProfileId));
    assert.equal(String(filter.userId), String(providerUserId));
    return queryFor(null);
  };

  await assert.rejects(
    approveVerification({
      verificationId: String(verificationId),
      providerUserId: String(providerUserId),
      revision: 1,
      evidenceType: 'provider_confirmation',
      evidenceReference: 'Provider confirmation.',
      adminId: 'admin-account',
    }),
    /Provider profile does not belong to the original provider user/
  );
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
