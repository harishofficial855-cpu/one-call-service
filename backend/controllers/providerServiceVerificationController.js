import mongoose from 'mongoose';
import User from '../models/User.js';
import Provider from '../models/Provider.js';
import Service from '../models/Service.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import ProviderServiceVerificationAudit from '../models/ProviderServiceVerificationAudit.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  approveVerification,
  createVerificationDraft,
  rejectVerification,
  revokeVerification,
} from '../services/providerVerificationService.js';

const legacyMappingStatus = (providerUserId, services) => {
  if (!providerUserId) return 'unmatched';
  const exact = (services || []).filter(
    (service) => service.createdBy?.toString() === providerUserId.toString()
  );
  if (exact.length === 1) return 'verified';
  if (exact.length > 1) return 'ambiguous';
  return 'unmatched';
};

export const listProviderVerifications = asyncHandler(async (req, res) => {
  const [users, profiles, services, verifications] = await Promise.all([
    User.find({ role: 'provider' })
      .select('name email phone approvalStatus rejectionReason isActive serviceCategory serviceName experience serviceLocation serviceDescription address availableTime createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    Provider.find().select('userId serviceCategory experience description location serviceLocations isVerified isActive createdAt').lean(),
    Service.find({}).select('name category description experience serviceLocation address availableTime providerName phone createdBy isActive').lean(),
    ProviderServiceVerification.find().lean(),
  ]);

  const profileByUser = new Map(profiles.map((profile) => [profile.userId?.toString(), profile]));
  const verificationByUser = new Map(verifications.map((verification) => [verification.providerUserId.toString(), verification]));

  const providers = users.map((user) => {
    const exactMatches = services.filter(
      (service) => service.createdBy?.toString() === user._id.toString()
    );
    const verification = verificationByUser.get(user._id.toString()) || null;
    const profile = profileByUser.get(user._id.toString()) || null;
    return {
      providerUserId: user._id,
      providerProfileId: profile?._id || null,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        approvalStatus: user.approvalStatus ?? null,
        isActive: user.isActive ?? null,
      },
      legacyMappingStatus: legacyMappingStatus(user._id, services),
      exactMatches: exactMatches.map((service) => ({
        _id: service._id,
        name: service.name,
        category: service.category,
        description: service.description,
        experience: service.experience,
        serviceLocation: service.serviceLocation,
        address: service.address,
        availableTime: service.availableTime,
        isActive: service.isActive,
        createdBy: service.createdBy,
      })),
      verification: verification
        ? {
          _id: verification._id,
          status: verification.status,
          publicationStatus: verification.publicationStatus,
          selectedServiceIds: verification.selectedServiceIds,
          primaryServiceId: verification.primaryServiceId,
          evidenceType: verification.evidenceType,
          evidenceReferenceHash: verification.evidenceReferenceHash,
          revision: verification.revision,
          approvedAt: verification.approvedAt,
          rejectedAt: verification.rejectedAt,
          revokedAt: verification.revokedAt,
        }
        : null,
    };
  });

  res.status(200).json({ success: true, count: providers.length, providers });
});

export const getProviderVerification = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.providerUserId)) {
    return res.status(400).json({ success: false, message: 'Invalid provider user ID.' });
  }
  const [user, profile, services, verification, audit] = await Promise.all([
    User.findOne({ _id: req.params.providerUserId, role: 'provider' })
      .select('name email phone approvalStatus rejectionReason isActive createdAt')
      .lean(),
    Provider.findOne({ userId: req.params.providerUserId }).lean(),
    Service.find({}).select('name category description experience serviceLocation address availableTime providerName phone createdBy isActive').lean(),
    ProviderServiceVerification.findOne({ providerUserId: req.params.providerUserId }).lean(),
    ProviderServiceVerificationAudit.find({ providerUserId: req.params.providerUserId })
      .sort({ createdAt: -1 })
      .select('-evidenceNotesHash')
      .lean(),
  ]);
  if (!user) return res.status(404).json({ success: false, message: 'Provider not found.' });

  const exactMatches = services.filter(
    (service) => service.createdBy?.toString() === req.params.providerUserId
  );
  res.status(200).json({
    success: true,
    provider: {
      user,
      profile,
      legacyMappingStatus: legacyMappingStatus(user._id, services),
      exactMatches,
      verification,
      audit,
    },
  });
});

export const createProviderVerification = asyncHandler(async (req, res) => {
  const { providerUserId } = req.params;
  const body = req.body || {};
  const verification = await createVerificationDraft({
    providerUserId,
    providerProfileId: body.providerProfileId,
    selectedServiceIds: body.selectedServiceIds,
    primaryServiceId: body.primaryServiceId,
    evidenceType: body.evidenceType,
    evidenceReference: body.evidenceReference,
    evidenceNotes: body.evidenceNotes,
    adminId: req.user.id,
  });
  res.status(201).json({ success: true, verification });
});

export const approveProviderVerification = asyncHandler(async (req, res) => {
  const { providerUserId, verificationId } = req.params;
  const body = req.body || {};
  const verification = await approveVerification({
    verificationId,
    providerUserId,
    revision: Number(body.revision),
    evidenceType: body.evidenceType,
    evidenceReference: body.evidenceReference,
    evidenceNotes: body.evidenceNotes,
    adminId: req.user.id,
  });
  res.status(200).json({ success: true, verification });
});

export const rejectProviderVerification = asyncHandler(async (req, res) => {
  const { providerUserId, verificationId } = req.params;
  const body = req.body || {};
  const verification = await rejectVerification({
    verificationId,
    providerUserId,
    revision: Number(body.revision),
    evidenceType: body.evidenceType,
    evidenceReference: body.evidenceReference,
    evidenceNotes: body.evidenceNotes,
    adminId: req.user.id,
  });
  res.status(200).json({ success: true, verification });
});

export const revokeProviderVerification = asyncHandler(async (req, res) => {
  const { providerUserId, verificationId } = req.params;
  const body = req.body || {};
  const verification = await revokeVerification({
    verificationId,
    providerUserId,
    revision: Number(body.revision),
    evidenceType: body.evidenceType,
    evidenceReference: body.evidenceReference,
    evidenceNotes: body.evidenceNotes,
    adminId: req.user.id,
  });
  res.status(200).json({ success: true, verification });
});
