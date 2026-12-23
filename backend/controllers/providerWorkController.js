import mongoose from 'mongoose';
import Provider from '../models/Provider.js';
import Service, { SERVICE_CATEGORIES } from '../models/Service.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import User from '../models/User.js';
import ServiceCategory from '../models/ServiceCategory.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const WORK_FIELDS = 'name category description basePrice image estimatedTime isActive isDeleted archivedAt createdBy providerName phone experience serviceLocation address availableTime profilePhoto createdAt updatedAt';

const getProviderOwner = async (providerUserId) => {
  if (!mongoose.isValidObjectId(providerUserId)) return { error: 'Select a valid provider.' };
  const user = await User.findOne({ _id: providerUserId, role: 'provider' })
    .select('name phone experience serviceCategory serviceLocation address availableTime isActive approvalStatus');
  if (!user) return { error: 'Provider account not found.', status: 404 };
  const profile = await Provider.findOne({ userId: user._id })
    .select('serviceCategory experience location serviceLocations isActive isVerified');
  const category = profile?.serviceCategory || user.serviceCategory;
  const isDynamicCategory = category && !SERVICE_CATEGORIES.includes(category)
    ? await ServiceCategory.exists({ name: category, isActive: true })
    : false;
  if (!SERVICE_CATEGORIES.includes(category) && !isDynamicCategory) {
    return { error: 'This provider must have a supported service category before works can be added.' };
  }
  return { user, profile, category };
};

const getOwnProviderOwner = async (providerUserId) => {
  const owner = await getProviderOwner(providerUserId);
  if (owner.error) return owner;
  if (
    !owner.profile?.isActive || !owner.profile?.isVerified ||
    !owner.user.isActive || owner.user.approvalStatus !== 'Approved'
  ) {
    return { error: 'Provider account must be approved and active to manage works.', status: 403 };
  }
  return owner;
};

const validateWork = (body, { isUpdate = false } = {}) => {
  const updates = {};
  if (!isUpdate || body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 160) {
      return { error: 'Work name is required and must be 160 characters or fewer.' };
    }
    updates.name = body.name.trim();
  }
  if (!isUpdate || body.basePrice !== undefined) {
    const price = typeof body.basePrice === 'number' ? body.basePrice : Number(body.basePrice);
    if (!Number.isFinite(price) || price <= 0 || price > 10000000) {
      return { error: 'Enter a fixed price greater than ₹0 and no more than ₹10,000,000.' };
    }
    updates.basePrice = price;
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') return { error: 'Work status must be active or inactive.' };
    updates.isActive = body.isActive;
  }
  if (body.isDeleted !== undefined) {
    if (typeof body.isDeleted !== 'boolean') return { error: 'Work removal status is invalid.' };
    updates.isDeleted = body.isDeleted;
    updates.archivedAt = body.isDeleted ? new Date() : null;
    if (body.isDeleted) updates.isActive = false;
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.length > 9000) {
      return { error: 'Work description must be 9,000 characters or fewer.' };
    }
    updates.description = body.description.trim();
  }
  if (body.estimatedTime !== undefined) {
    if (typeof body.estimatedTime !== 'string' || body.estimatedTime.length > 100) {
      return { error: 'Estimated work duration must be 100 characters or fewer.' };
    }
    updates.estimatedTime = body.estimatedTime.trim();
  }
  return { updates };
};

const getExclusivelyLinkedLegacyServiceIds = async (providerUserId, candidateServiceIds) => {
  if (!candidateServiceIds.length) return [];
  const candidateIds = new Set(candidateServiceIds.map(String));
  const verifications = await ProviderServiceVerification.find({
    selectedServiceIds: { $in: candidateServiceIds },
    status: 'approved',
    publicationStatus: 'published',
  })
    .select('providerUserId selectedServiceIds')
    .lean();
  const ownersByServiceId = new Map(
    candidateServiceIds.map((serviceId) => [String(serviceId), new Set()])
  );
  verifications.forEach((verification) => {
    verification.selectedServiceIds.forEach((serviceId) => {
      const key = String(serviceId);
      if (candidateIds.has(key)) ownersByServiceId.get(key).add(String(verification.providerUserId));
    });
  });
  return candidateServiceIds.filter((serviceId) => {
    const owners = ownersByServiceId.get(String(serviceId));
    return owners.size === 1 && owners.has(String(providerUserId));
  });
};

const listWorks = async (res, providerUserId, includeVerifiedLegacyWorks = false) => {
  const verification = includeVerifiedLegacyWorks
    ? await ProviderServiceVerification.findOne({
      providerUserId,
      status: 'approved',
      publicationStatus: 'published',
    }).select('selectedServiceIds').lean()
    : null;
  const linkedServiceIds = await getExclusivelyLinkedLegacyServiceIds(
    providerUserId,
    verification?.selectedServiceIds || []
  );
  const works = await Service.find({
    $or: [
      { createdBy: providerUserId },
      { _id: { $in: linkedServiceIds }, createdBy: null },
    ],
  })
    .select(WORK_FIELDS)
    .sort({ createdAt: 1 })
    .lean();
  return res.status(200).json({ success: true, count: works.length, works });
};

export const getOwnProviderWorks = asyncHandler(async (req, res) => {
  const owner = await getOwnProviderOwner(req.user.id);
  if (owner.error) return res.status(owner.status || 400).json({ success: false, message: owner.error });
  return listWorks(res, owner.user._id);
});

export const getAdminProviderWorks = asyncHandler(async (req, res) => {
  const owner = await getProviderOwner(req.params.providerUserId);
  if (owner.error) return res.status(owner.status || 400).json({ success: false, message: owner.error });
  return listWorks(res, owner.user._id, true);
});

const createWork = async (req, res, owner) => {
  const { updates, error } = validateWork(req.body || {});
  if (error) return res.status(400).json({ success: false, message: error });
  const { user, profile, category } = owner;
  const service = await Service.create({
    ...updates,
    category,
    isActive: req.body.isActive === undefined ? true : updates.isActive,
    createdBy: user._id,
    providerName: user.name,
    phone: user.phone,
    experience: profile?.experience || user.experience || '',
    serviceLocation: profile?.location || user.serviceLocation || '',
    address: typeof user.address === 'string'
      ? user.address
      : [user.address?.street, user.address?.area, user.address?.city].filter(Boolean).join(', '),
    availableTime: user.availableTime || '',
    profilePhoto: '',
    image: '',
  });
  return res.status(201).json({ success: true, message: 'Work added successfully.', work: service });
};

export const createOwnProviderWork = asyncHandler(async (req, res) => {
  const owner = await getOwnProviderOwner(req.user.id);
  if (owner.error) return res.status(owner.status || 400).json({ success: false, message: owner.error });
  return createWork(req, res, owner);
});

export const createAdminProviderWork = asyncHandler(async (req, res) => {
  const owner = await getProviderOwner(req.params.providerUserId);
  if (owner.error) return res.status(owner.status || 400).json({ success: false, message: owner.error });
  return createWork(req, res, owner);
});

const updateWork = async (req, res, providerUserId, workId, linkedServiceIds = []) => {
  if (!mongoose.isValidObjectId(workId)) {
    return res.status(400).json({ success: false, message: 'Select a valid work.' });
  }
  const { updates, error } = validateWork(req.body || {}, { isUpdate: true });
  if (error) return res.status(400).json({ success: false, message: error });
  if (!Object.keys(updates).length) {
    return res.status(400).json({ success: false, message: 'No valid work changes were provided.' });
  }
  const work = await Service.findOneAndUpdate(
    {
      _id: workId,
      $or: [
        { createdBy: providerUserId },
        { _id: { $in: linkedServiceIds }, createdBy: null },
      ],
    },
    { $set: updates },
    { returnDocument: 'after', runValidators: true }
  );
  if (!work) return res.status(404).json({ success: false, message: 'Work not found for this provider.' });
  return res.status(200).json({ success: true, message: 'Work updated successfully.', work });
};

export const updateOwnProviderWork = asyncHandler(async (req, res) => {
  const owner = await getOwnProviderOwner(req.user.id);
  if (owner.error) return res.status(owner.status || 400).json({ success: false, message: owner.error });
  return updateWork(req, res, owner.user._id, req.params.workId);
});

export const updateAdminProviderWork = asyncHandler(async (req, res) => {
  const owner = await getProviderOwner(req.params.providerUserId);
  if (owner.error) return res.status(owner.status || 400).json({ success: false, message: owner.error });
  const verification = await ProviderServiceVerification.findOne({
    providerUserId: owner.user._id,
    status: 'approved',
    publicationStatus: 'published',
  })
    .select('selectedServiceIds')
    .lean();
  const linkedServiceIds = await getExclusivelyLinkedLegacyServiceIds(
    owner.user._id,
    verification?.selectedServiceIds || []
  );
  return updateWork(req, res, owner.user._id, req.params.workId, linkedServiceIds);
});

const removeWork = async (res, providerUserId, workId, linkedServiceIds = []) => {
  if (!mongoose.isValidObjectId(workId)) {
    return res.status(400).json({ success: false, message: 'Select a valid work.' });
  }
  const work = await Service.findOneAndUpdate(
    {
      _id: workId,
      $or: [
        { createdBy: providerUserId },
        { _id: { $in: linkedServiceIds }, createdBy: null },
      ],
    },
    { $set: { isActive: false, isDeleted: true, archivedAt: new Date() } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!work) return res.status(404).json({ success: false, message: 'Work not found for this provider.' });
  return res.status(200).json({ success: true, message: 'Work removed from the customer catalog.', work });
};

export const deleteOwnProviderWork = asyncHandler(async (req, res) => {
  const owner = await getOwnProviderOwner(req.user.id);
  if (owner.error) return res.status(owner.status || 400).json({ success: false, message: owner.error });
  return removeWork(res, owner.user._id, req.params.workId);
});

export const deleteAdminProviderWork = asyncHandler(async (req, res) => {
  const owner = await getProviderOwner(req.params.providerUserId);
  if (owner.error) return res.status(owner.status || 400).json({ success: false, message: owner.error });
  const verification = await ProviderServiceVerification.findOne({
    providerUserId: owner.user._id,
    status: 'approved',
    publicationStatus: 'published',
  })
    .select('selectedServiceIds')
    .lean();
  const linkedServiceIds = await getExclusivelyLinkedLegacyServiceIds(
    owner.user._id,
    verification?.selectedServiceIds || []
  );
  return removeWork(res, owner.user._id, req.params.workId, linkedServiceIds);
});
