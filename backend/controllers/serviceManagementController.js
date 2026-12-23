import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Service, { SERVICE_CATEGORIES } from '../models/Service.js';
import ServiceAdminAudit from '../models/ServiceAdminAudit.js';
import ServiceCategory from '../models/ServiceCategory.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const ADMIN_FIELDS = [
  'name', 'category', 'description', 'basePrice', 'originalPrice',
  'discountPercent', 'priceType', 'inspectionCharge', 'durationMinutes',
  'image', 'estimatedTime', 'commissionPercent',
];
const PROVIDER_FIELDS = [
  'name', 'category', 'description', 'basePrice', 'originalPrice',
  'discountPercent', 'priceType', 'inspectionCharge', 'durationMinutes',
  'image', 'estimatedTime', 'serviceLocation', 'address', 'availableTime',
];
const PROVIDER_IDENTITY_FIELDS = new Set(['providerName', 'phone', 'experience', 'profilePhoto']);
const NUMERIC_FIELDS = new Set([
  'basePrice', 'originalPrice', 'discountPercent', 'inspectionCharge',
  'durationMinutes', 'commissionPercent',
]);
const SNAPSHOT_FIELDS = [
  'name', 'category', 'description', 'basePrice', 'originalPrice',
  'discountPercent', 'priceType', 'inspectionCharge', 'durationMinutes',
  'image', 'estimatedTime', 'isActive', 'approvalStatus', 'moderationStatus',
  'rejectionReason', 'suspensionReason', 'reviewedByAdminId', 'reviewedAt',
  'deletedAt', 'deletedByAdminId', 'isDeleted', 'archivedAt', 'createdBy',
];

class ServiceManagementError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

const objectBody = (body) => (
  body && typeof body === 'object' && !Array.isArray(body)
);

const extractFields = (body, allowedFields, { allowProviderIdentity = false } = {}) => {
  if (!objectBody(body)) throw new ServiceManagementError(400, 'A service object is required.');

  const allowed = new Set(allowedFields);
  const fields = {};
  for (const [field, value] of Object.entries(body)) {
    if (allowProviderIdentity && PROVIDER_IDENTITY_FIELDS.has(field)) continue;
    if (!allowed.has(field)) {
      throw new ServiceManagementError(400, `The ${field} field cannot be changed through this endpoint.`);
    }
    if (NUMERIC_FIELDS.has(field)) {
      if (field === 'originalPrice' && value === '') {
        fields[field] = null;
        continue;
      }
      const number = Number(value);
      if (value === '' || value === null || !Number.isFinite(number)) {
        throw new ServiceManagementError(400, `${field} must be a valid number.`);
      }
      fields[field] = number;
      continue;
    }
    if (typeof value !== 'string' && value !== null) {
      throw new ServiceManagementError(400, `${field} must be a string.`);
    }
    fields[field] = typeof value === 'string' ? value.trim() : value;
  }
  return fields;
};

const requireServiceBasics = (fields) => {
  if (typeof fields.name !== 'string' || !fields.name.trim()) {
    throw new ServiceManagementError(400, 'Service name is required.');
  }
  if (typeof fields.category !== 'string' || !fields.category.trim()) {
    throw new ServiceManagementError(400, 'Service category is required.');
  }
};

const validateCategory = async (category, session) => {
  if (SERVICE_CATEGORIES.includes(category)) return;
  let query = ServiceCategory.exists({ name: category, isActive: true });
  if (session) query = query.session(session);
  if (!await query) throw new ServiceManagementError(400, 'Select an active service category.');
};

const serviceSnapshot = (service) => Object.fromEntries(
  SNAPSHOT_FIELDS
    .filter((field) => service[field] !== undefined)
    .map((field) => [field, service[field]])
);

const requireProviderAccount = async (userId) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw new ServiceManagementError(403, 'Provider account could not be verified.');
  }
  const user = await User.findById(userId).select('name phone role approvalStatus isActive profilePhoto serviceLocation experience').lean();
  if (!user || user.role !== 'provider' || user.isActive === false || user.approvalStatus === 'Rejected') {
    throw new ServiceManagementError(403, 'An active provider account is required to manage services.');
  }
  return user;
};

const recordAdminMutation = async ({ serviceId, adminId, action, reason = '', mutate }) => {
  if (!mongoose.isValidObjectId(serviceId)) {
    throw new ServiceManagementError(400, 'Invalid service ID.');
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      const service = await Service.findById(serviceId).session(session).lean();
      if (!service || service.deletedAt || service.archivedAt || service.isDeleted) {
        throw new ServiceManagementError(404, 'Service not found.');
      }

      const { changes, auditAction = action, auditReason = reason } = await mutate(service, session);
      const filter = { _id: service._id };
      if (service.updatedAt) filter.updatedAt = service.updatedAt;
      const updated = await Service.findOneAndUpdate(
        filter,
        { $set: changes, $inc: { __v: 1 } },
        { returnDocument: 'after', runValidators: true, session }
      );
      if (!updated) throw new ServiceManagementError(409, 'Service changed while this action was being processed. Refresh and retry.');

      await ServiceAdminAudit.create([{
        eventId: crypto.randomUUID(),
        serviceId: service._id,
        adminId: String(adminId),
        action: auditAction,
        reason: auditReason,
        before: serviceSnapshot(service),
        after: serviceSnapshot(updated),
      }], { session });
      result = updated;
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const hasProviderIdentity = (service) => Boolean(
  service.providerName?.trim() || service.phone?.trim()
);

const requireApprovedServiceProvider = async (service, session, action) => {
  let providerId = service.createdBy;
  if (!providerId && hasProviderIdentity(service)) {
    let query = ProviderServiceVerification.find({ selectedServiceIds: service._id })
      .select('providerUserId');
    if (session) query = query.session(session);
    const verifications = await query.lean();
    const providerIds = [...new Set(verifications.map(({ providerUserId }) => String(providerUserId)))];
    if (providerIds.length !== 1) {
      throw new ServiceManagementError(
        409,
        providerIds.length
          ? 'A single verified provider association is required before managing this service.'
          : 'Link this service to a provider account and approve the provider before managing it.'
      );
    }
    [providerId] = providerIds;
  }
  if (!providerId) return;

  const owner = await User.findById(providerId)
    .select('role approvalStatus isActive')
    .session(session)
    .lean();
  if (!owner || owner.role !== 'provider' || owner.isActive === false || owner.approvalStatus !== 'Approved') {
    const message = action === 'activate'
      ? 'Only services owned by an active, approved provider can be activated.'
      : 'Approve the provider account before approving its services.';
    throw new ServiceManagementError(409, message);
  }
};

export const getAdminServices = asyncHandler(async (req, res) => {
  const services = await Service.find()
    .sort({ category: 1, name: 1 })
    .populate('createdBy', 'name email phone role approvalStatus isActive')
    .lean();
  const providerOwnedLegacyServices = services.filter(
    (service) => !service.createdBy && hasProviderIdentity(service)
  );
  const providerLinks = new Map();
  if (providerOwnedLegacyServices.length) {
    const verifications = await ProviderServiceVerification.find({
      selectedServiceIds: { $in: providerOwnedLegacyServices.map(({ _id }) => _id) },
    })
      .select('providerUserId selectedServiceIds')
      .populate('providerUserId', 'name email phone role approvalStatus isActive')
      .lean();
    for (const verification of verifications) {
      for (const serviceId of verification.selectedServiceIds || []) {
        const key = String(serviceId);
        const owners = providerLinks.get(key) || new Map();
        const provider = verification.providerUserId;
        owners.set(String(provider?._id || provider), provider);
        providerLinks.set(key, owners);
      }
    }
  }
  const rows = services.map((service) => {
    if (service.createdBy) {
      const providerAccount = typeof service.createdBy === 'object' && service.createdBy.email
        ? service.createdBy
        : null;
      return {
        ...service,
        providerAccount,
        providerLinkStatus: providerAccount ? 'linked' : 'unlinked',
      };
    }
    if (!hasProviderIdentity(service)) {
      return { ...service, providerAccount: null, providerLinkStatus: 'platform' };
    }
    const owners = providerLinks.get(String(service._id));
    if (!owners?.size) {
      return { ...service, providerAccount: null, providerLinkStatus: 'unlinked' };
    }
    if (owners.size > 1) {
      return { ...service, providerAccount: null, providerLinkStatus: 'ambiguous' };
    }
    const [providerAccount] = owners.values();
    return {
      ...service,
      providerAccount: typeof providerAccount === 'object' ? providerAccount : null,
      providerLinkStatus: typeof providerAccount === 'object' ? 'linked' : 'unlinked',
    };
  });
  res.status(200).json({ success: true, count: rows.length, services: rows });
});

export const createAdminService = asyncHandler(async (req, res) => {
  if (!objectBody(req.body)) throw new ServiceManagementError(400, 'A service object is required.');
  const { isActive: requestedActiveState, ...serviceBody } = req.body;
  const fields = extractFields(serviceBody, ADMIN_FIELDS);
  requireServiceBasics(fields);
  await validateCategory(fields.category);
  const isActive = requestedActiveState === undefined ? true : requestedActiveState;
  if (typeof isActive !== 'boolean') {
    throw new ServiceManagementError(400, 'isActive must be a boolean.');
  }

  const session = await mongoose.startSession();
  try {
    let service;
    await session.withTransaction(async () => {
      const [created] = await Service.create([{
        ...fields,
        isActive,
        approvalStatus: 'Approved',
        moderationStatus: 'Active',
        createdBy: null,
      }], { session });
      await ServiceAdminAudit.create([{
        eventId: crypto.randomUUID(),
        serviceId: created._id,
        adminId: String(req.user.id),
        action: 'created',
        after: serviceSnapshot(created),
      }], { session });
      service = created;
    });
    res.status(201).json({ success: true, message: 'Service created successfully.', service });
  } finally {
    await session.endSession();
  }
});

export const updateAdminService = asyncHandler(async (req, res) => {
  const fields = extractFields(req.body, ADMIN_FIELDS);
  if (!Object.keys(fields).length) {
    throw new ServiceManagementError(400, 'Provide at least one service field to update.');
  }
  if (fields.category) await validateCategory(fields.category);
  const service = await recordAdminMutation({
    serviceId: req.params.id,
    adminId: req.user.id,
    action: 'updated',
    mutate: () => ({ changes: fields }),
  });
  res.status(200).json({ success: true, message: 'Service updated successfully.', service });
});

export const updateAdminServiceStatus = asyncHandler(async (req, res) => {
  if (!objectBody(req.body)) throw new ServiceManagementError(400, 'A service management action is required.');
  const { action, reason } = req.body || {};
  const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
  const reasonRequired = ['reject', 'suspend'].includes(action);
  if (!['approve', 'reject', 'activate', 'deactivate', 'suspend', 'unsuspend'].includes(action)) {
    throw new ServiceManagementError(400, 'Choose a valid service management action.');
  }
  if (reasonRequired && !trimmedReason) {
    throw new ServiceManagementError(400, 'A reason is required for this action.');
  }
  if (trimmedReason.length > 500) {
    throw new ServiceManagementError(400, 'Reason cannot exceed 500 characters.');
  }

  const service = await recordAdminMutation({
    serviceId: req.params.id,
    adminId: req.user.id,
    action: ({
      approve: 'approved',
      reject: 'rejected',
      activate: 'activated',
      deactivate: 'deactivated',
      suspend: 'suspended',
      unsuspend: 'unsuspended',
    })[action],
    reason: trimmedReason,
    mutate: async (current, session) => {
      const now = new Date();
      if (action === 'approve') {
        await requireApprovedServiceProvider(current, session, action);
        return {
          changes: {
            approvalStatus: 'Approved',
            rejectionReason: '',
            reviewedByAdminId: String(req.user.id),
            reviewedAt: now,
            isActive: current.moderationStatus !== 'Suspended',
          },
        };
      }
      if (action === 'reject') {
        return {
          changes: {
            approvalStatus: 'Rejected',
            rejectionReason: trimmedReason,
            reviewedByAdminId: String(req.user.id),
            reviewedAt: now,
            isActive: false,
          },
          auditReason: trimmedReason,
        };
      }
      if (action === 'activate') {
        if (current.approvalStatus !== 'Approved' || current.moderationStatus === 'Suspended') {
          throw new ServiceManagementError(409, 'Only approved, non-suspended services can be activated.');
        }
        await requireApprovedServiceProvider(current, session, action);
        return { changes: { isActive: true } };
      }
      if (action === 'deactivate') return { changes: { isActive: false } };
      if (action === 'suspend') {
        return {
          changes: { moderationStatus: 'Suspended', suspensionReason: trimmedReason, isActive: false },
          auditReason: trimmedReason,
        };
      }
      return {
        changes: { moderationStatus: 'Active', suspensionReason: '' },
      };
    },
  });
  res.status(200).json({ success: true, message: `Service ${action} successful.`, service });
});

export const deleteAdminService = asyncHandler(async (req, res) => {
  const service = await recordAdminMutation({
    serviceId: req.params.id,
    adminId: req.user.id,
    action: 'deleted',
    mutate: () => ({
      changes: {
        isActive: false,
        deletedAt: new Date(),
        deletedByAdminId: String(req.user.id),
      },
    }),
  });
  res.status(200).json({ success: true, message: 'Service archived. Provider and service records were preserved.', service });
});

export const getProviderServices = asyncHandler(async (req, res) => {
  await requireProviderAccount(req.user.id);
  const services = await Service.find({ createdBy: req.user.id, deletedAt: null })
    .sort({ createdAt: -1 })
    .lean();
  res.status(200).json({ success: true, count: services.length, services });
});

export const createProviderService = asyncHandler(async (req, res) => {
  const user = await requireProviderAccount(req.user.id);
  const fields = extractFields(req.body, PROVIDER_FIELDS, { allowProviderIdentity: true });
  requireServiceBasics(fields);
  await validateCategory(fields.category);

  const service = await Service.create({
    ...fields,
    isActive: false,
    approvalStatus: 'Pending',
    moderationStatus: 'Active',
    providerName: user.name,
    phone: user.phone,
    experience: user.experience || '',
    profilePhoto: user.profilePhoto || '',
    createdBy: req.user.id,
  });
  res.status(201).json({
    success: true,
    message: 'Service submitted for admin approval. It will be published after approval.',
    service,
  });
});

export const updateProviderService = asyncHandler(async (req, res) => {
  await requireProviderAccount(req.user.id);
  const fields = extractFields(req.body, PROVIDER_FIELDS);
  if (!Object.keys(fields).length) {
    throw new ServiceManagementError(400, 'Provide at least one service field to update.');
  }
  if (fields.category) await validateCategory(fields.category);

  const service = await Service.findOneAndUpdate(
    { _id: req.params.id, createdBy: req.user.id, deletedAt: null },
    {
      $set: {
        ...fields,
        approvalStatus: 'Pending',
        rejectionReason: '',
        reviewedByAdminId: null,
        reviewedAt: null,
        isActive: false,
      },
      $inc: { __v: 1 },
    },
    { returnDocument: 'after', runValidators: true }
  );
  if (!service) return res.status(404).json({ success: false, message: 'Service not found for this provider.' });
  res.status(200).json({
    success: true,
    message: 'Service changes submitted for admin approval.',
    service,
  });
});

export const updateProviderServiceStatus = asyncHandler(async (req, res) => {
  const user = await requireProviderAccount(req.user.id);
  const { isActive } = req.body || {};
  if (typeof isActive !== 'boolean') {
    throw new ServiceManagementError(400, 'isActive must be a boolean.');
  }
  if (isActive && user.approvalStatus !== 'Approved') {
    throw new ServiceManagementError(403, 'Your provider account must be approved before publishing services.');
  }

  const service = await Service.findOne({ _id: req.params.id, createdBy: req.user.id, deletedAt: null });
  if (!service) return res.status(404).json({ success: false, message: 'Service not found for this provider.' });
  if (isActive && (service.approvalStatus !== 'Approved' || service.moderationStatus === 'Suspended')) {
    throw new ServiceManagementError(409, 'Only approved, non-suspended services can be activated.');
  }
  service.isActive = isActive;
  await service.save();
  res.status(200).json({
    success: true,
    message: isActive ? 'Service activated successfully.' : 'Service deactivated successfully.',
    service,
  });
});

export const deleteProviderService = asyncHandler(async (req, res) => {
  await requireProviderAccount(req.user.id);
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new ServiceManagementError(400, 'Invalid service ID.');
  }
  const service = await Service.findOneAndUpdate(
    { _id: req.params.id, createdBy: req.user.id, deletedAt: null },
    {
      $set: {
        isActive: false,
        isDeleted: true,
        archivedAt: new Date(),
        deletedAt: new Date(),
      },
      $inc: { __v: 1 },
    },
    { returnDocument: 'after', runValidators: true }
  );
  if (!service) throw new ServiceManagementError(404, 'Service not found for this provider.');
  res.status(200).json({
    success: true,
    message: 'Service archived. Its record and image were preserved.',
    service,
  });
});
