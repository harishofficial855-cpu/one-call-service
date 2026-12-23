import crypto from 'node:crypto';
import mongoose from 'mongoose';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import ProviderServiceVerificationAudit from '../models/ProviderServiceVerificationAudit.js';
import Provider from '../models/Provider.js';
import Service from '../models/Service.js';
import User from '../models/User.js';

export const hashEvidence = (value) => {
  if (typeof value !== 'string' || !value.trim()) return '';
  return crypto.createHash('sha256').update(value.trim()).digest('hex');
};

export const validateVerificationServiceIds = async (providerUserId, selectedServiceIds, session) => {
  if (!Array.isArray(selectedServiceIds) || selectedServiceIds.length === 0) {
    throw new Error('Select at least one service.');
  }
  if (selectedServiceIds.some((id) => !mongoose.isValidObjectId(id))) {
    throw new Error('One or more selected service IDs are invalid.');
  }
  const uniqueIds = [...new Set(selectedServiceIds.map((id) => id.toString()))];
  if (uniqueIds.length !== selectedServiceIds.length) {
    throw new Error('Duplicate service selections are not allowed.');
  }
  const query = Service.find({
    _id: { $in: uniqueIds },
    isDeleted: { $ne: true },
    archivedAt: null,
    deletedAt: null,
    moderationStatus: { $ne: 'Suspended' },
  });
  if (session) query.session(session);
  const services = await query.lean();
  if (services.length !== uniqueIds.length) {
    throw new Error('One or more selected services are unavailable.');
  }
  if (services.some((service) => (
    service.createdBy &&
    service.createdBy.toString() !== providerUserId.toString()
  ))) {
    throw new Error('A service owned by another provider cannot be mapped.');
  }
  const manuallyMappedServices = services.filter(
    (service) => service.createdBy?.toString() !== providerUserId.toString()
  );
  const publicManualService = (service) => (
    service.isActive === true &&
    (!service.approvalStatus || service.approvalStatus === 'Approved')
  );
  if (manuallyMappedServices.some((service) => !publicManualService(service))) {
    throw new Error('Manually mapped services must already be public. Provider-owned pending services can be verified directly.');
  }
  const manualEvidenceRequired = manuallyMappedServices.length > 0;
  return { uniqueIds, services, manualEvidenceRequired };
};

export const createVerificationDraft = async ({
  providerUserId,
  providerProfileId,
  selectedServiceIds,
  primaryServiceId,
  evidenceType,
  evidenceReference,
  evidenceNotes,
  adminId,
}) => {
  if (!mongoose.isValidObjectId(providerUserId)) {
    throw new Error('A valid provider user ID is required.');
  }
  const providerUser = await User.findOne({ _id: providerUserId, role: 'provider' }).lean();
  if (!providerUser) throw new Error('Original provider user was not found.');

  let providerProfile = null;
  if (providerProfileId) {
    if (!mongoose.isValidObjectId(providerProfileId)) {
      throw new Error('A valid provider profile ID is required.');
    }
    providerProfile = await Provider.findOne({
      _id: providerProfileId,
      userId: providerUser._id,
    }).lean();
    if (!providerProfile) {
      throw new Error('Provider profile does not belong to the original provider user.');
    }
  }
  if (
    providerProfile &&
    providerProfile.userId?.toString() !== providerUserId.toString()
  ) {
    throw new Error('Provider profile does not belong to the selected provider account.');
  }

  const { uniqueIds, manualEvidenceRequired } = await validateVerificationServiceIds(
    providerUserId,
    selectedServiceIds
  );
  if (primaryServiceId && !uniqueIds.includes(primaryServiceId.toString())) {
    throw new Error('Primary service must be included in the selected services.');
  }
  if (manualEvidenceRequired && (!evidenceType || !evidenceReference?.trim())) {
    throw new Error('Evidence type and reference are required for manual verification.');
  }

  const existing = await ProviderServiceVerification.findOne({ providerUserId });
  if (existing) throw new Error('A verification record already exists for this provider.');

  const verification = await ProviderServiceVerification.create({
    providerUserId,
    providerProfileId: providerProfile?._id || null,
    selectedServiceIds: uniqueIds,
    primaryServiceId: primaryServiceId || null,
    status: 'draft',
    publicationStatus: 'draft',
    evidenceType: evidenceType || 'provider_confirmation',
    evidenceReference: evidenceReference?.trim() || '',
    evidenceReferenceHash: hashEvidence(evidenceReference),
    evidenceNotes: evidenceNotes?.trim() || '',
    revision: 1,
    createdByAdminId: adminId,
  });

  await ProviderServiceVerificationAudit.create({
    eventId: crypto.randomUUID(),
    verificationId: verification._id,
    providerUserId,
    adminId,
    action: 'created',
    previousStatus: null,
    newStatus: 'draft',
    previousRevision: null,
    newRevision: 1,
    selectedServiceIdsBefore: [],
    selectedServiceIdsAfter: uniqueIds,
    evidenceReferenceHash: hashEvidence(evidenceReference),
    evidenceNotesHash: hashEvidence(evidenceNotes),
    actorRole: 'admin',
  });

  return verification;
};

const auditAction = async (models, data, session) => {
  await models.audit.create([data], { ordered: true, session });
};

export const approveVerification = async ({
  verificationId,
  providerUserId,
  revision,
  evidenceReference,
  evidenceType,
  evidenceNotes,
  selectedServiceIds,
  adminId,
}) => {
  if (!mongoose.isValidObjectId(verificationId) || !mongoose.isValidObjectId(providerUserId)) {
    throw new Error('Invalid verification or provider ID.');
  }
  if (!Number.isInteger(revision) || revision < 1) {
    throw new Error('A valid revision is required.');
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const verification = await ProviderServiceVerification.findOne({
        _id: verificationId,
        providerUserId,
        revision,
      }).session(session);
      if (!verification) {
        throw new Error('Verification changed or no longer matches. Refresh and try again.');
      }
      const providerUser = await User.findOne({ _id: providerUserId, role: 'provider' })
        .session(session)
        .lean();
      if (!providerUser) throw new Error('Original provider user was not found.');
      if (verification.providerProfileId) {
        const providerProfile = await Provider.findOne({
          _id: verification.providerProfileId,
          userId: providerUser._id,
        }).session(session).lean();
        if (!providerProfile) {
          throw new Error('Provider profile does not belong to the original provider user.');
        }
      }
      if (!verification.selectedServiceIds?.length) {
        throw new Error('At least one service must be selected.');
      }
      if (!evidenceType || !evidenceReference?.trim()) {
        throw new Error('Evidence type and reference are required for approval.');
      }

      const effectiveSelectedIds = Array.isArray(selectedServiceIds) && selectedServiceIds.length
        ? selectedServiceIds
        : verification.selectedServiceIds;
      const { uniqueIds, services, manualEvidenceRequired } = await validateVerificationServiceIds(
        providerUserId,
        effectiveSelectedIds,
        session
      );
      if (manualEvidenceRequired && evidenceType === 'provider_confirmation') {
        // Explicit provider confirmation is sufficient evidence for an unmatched mapping.
      }

      const now = new Date();
      const update = await ProviderServiceVerification.findOneAndUpdate(
        { _id: verificationId, providerUserId, revision },
        {
          $set: {
            status: 'approved',
            publicationStatus: 'published',
            evidenceType,
            evidenceReference: evidenceReference.trim(),
            evidenceReferenceHash: hashEvidence(evidenceReference),
            evidenceNotes: evidenceNotes?.trim() || '',
            selectedServiceIds: uniqueIds,
            revision: revision + 1,
            approvedByAdminId: adminId,
            approvedAt: now,
            rejectedByAdminId: null,
            rejectedAt: null,
            revokedByAdminId: null,
            revokedAt: null,
          },
        },
        { returnDocument: 'after', runValidators: true, session }
      );
      if (!update) throw new Error('Verification changed during approval.');

      await auditAction(
        { audit: ProviderServiceVerificationAudit },
        {
          eventId: crypto.randomUUID(),
          verificationId,
          providerUserId,
          adminId,
          action: 'approved',
          previousStatus: verification.status,
          newStatus: 'approved',
          previousRevision: revision,
          newRevision: revision + 1,
          selectedServiceIdsBefore: verification.selectedServiceIds,
          selectedServiceIdsAfter: services.map((service) => service._id),
          evidenceReferenceHash: hashEvidence(evidenceReference),
          evidenceNotesHash: hashEvidence(evidenceNotes),
          actorRole: 'admin',
        },
        session
      );
      result = update;
    });
    return result;
  } finally {
    await session.endSession();
  }
};

export const rejectVerification = async ({
  verificationId,
  providerUserId,
  revision,
  evidenceType,
  evidenceReference,
  evidenceNotes,
  adminId,
}) => {
  if (!mongoose.isValidObjectId(verificationId) || !mongoose.isValidObjectId(providerUserId)) {
    throw new Error('Invalid verification or provider ID.');
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const verification = await ProviderServiceVerification.findOne({
        _id: verificationId,
        providerUserId,
        revision,
      }).session(session);
      if (!verification) throw new Error('Verification changed or no longer matches.');

      const now = new Date();
      const update = await ProviderServiceVerification.findOneAndUpdate(
        { _id: verificationId, providerUserId, revision },
        {
          $set: {
            status: 'rejected',
            publicationStatus: 'draft',
            revision: revision + 1,
            rejectedByAdminId: adminId,
            rejectedAt: now,
            approvedByAdminId: null,
            approvedAt: null,
            revokedByAdminId: null,
            revokedAt: null,
            evidenceType: evidenceType || verification.evidenceType || 'provider_confirmation',
            evidenceReference: evidenceReference?.trim() || '',
            evidenceReferenceHash: hashEvidence(evidenceReference),
            evidenceNotes: evidenceNotes?.trim() || '',
          },
        },
        { returnDocument: 'after', runValidators: true, session }
      );
      if (!update) throw new Error('Verification changed during rejection.');

      await auditAction(
        { audit: ProviderServiceVerificationAudit },
        {
          eventId: crypto.randomUUID(),
          verificationId,
          providerUserId,
          adminId,
          action: 'rejected',
          previousStatus: verification.status,
          newStatus: 'rejected',
          previousRevision: revision,
          newRevision: revision + 1,
          selectedServiceIdsBefore: verification.selectedServiceIds,
          selectedServiceIdsAfter: verification.selectedServiceIds,
          evidenceReferenceHash: hashEvidence(evidenceReference),
          evidenceNotesHash: hashEvidence(evidenceNotes),
          actorRole: 'admin',
        },
        session
      );
      result = update;
    });
    return result;
  } finally {
    await session.endSession();
  }
};

export const revokeVerification = async ({
  verificationId,
  providerUserId,
  revision,
  evidenceType,
  evidenceReference,
  evidenceNotes,
  adminId,
}) => {
  if (!mongoose.isValidObjectId(verificationId) || !mongoose.isValidObjectId(providerUserId)) {
    throw new Error('Invalid verification or provider ID.');
  }
  if (!Number.isInteger(revision) || revision < 1) {
    throw new Error('A valid revision is required.');
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const verification = await ProviderServiceVerification.findOne({
        _id: verificationId,
        providerUserId,
        revision,
        status: { $ne: 'revoked' },
      }).session(session);
      if (!verification) {
        throw new Error('Verification changed or is already revoked.');
      }

      const update = await ProviderServiceVerification.findOneAndUpdate(
        { _id: verificationId, providerUserId, revision, status: { $ne: 'revoked' } },
        {
          $set: {
            status: 'revoked',
            publicationStatus: 'revoked',
            revision: revision + 1,
            revokedByAdminId: adminId,
            revokedAt: new Date(),
            approvedByAdminId: null,
            approvedAt: null,
            evidenceType: evidenceType || verification.evidenceType || 'provider_confirmation',
            evidenceReference: evidenceReference?.trim() || verification.evidenceReference || '',
            evidenceReferenceHash: hashEvidence(evidenceReference || verification.evidenceReference),
            evidenceNotes: evidenceNotes?.trim() || verification.evidenceNotes || '',
          },
        },
        { returnDocument: 'after', runValidators: true, session }
      );
      if (!update) throw new Error('Verification changed during revocation.');

      await auditAction(
        { audit: ProviderServiceVerificationAudit },
        {
          eventId: crypto.randomUUID(),
          verificationId,
          providerUserId,
          adminId,
          action: 'revoked',
          previousStatus: verification.status,
          newStatus: 'revoked',
          previousRevision: revision,
          newRevision: revision + 1,
          selectedServiceIdsBefore: verification.selectedServiceIds,
          selectedServiceIdsAfter: verification.selectedServiceIds,
          evidenceReferenceHash: hashEvidence(evidenceReference || verification.evidenceReference),
          evidenceNotesHash: hashEvidence(evidenceNotes || verification.evidenceNotes),
          actorRole: 'admin',
        },
        session
      );
      result = update;
    });
    return result;
  } finally {
    await session.endSession();
  }
};
