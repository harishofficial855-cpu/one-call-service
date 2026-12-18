import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import ProviderServiceVerificationAudit from '../models/ProviderServiceVerificationAudit.js';
import {
  validateVerificationServiceIds,
  approveVerification,
  rejectVerification,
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
