import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Commission from '../models/Commission.js';
import Lead from '../models/Lead.js';
import Notification from '../models/Notification.js';
import Provider from '../models/Provider.js';
import ProviderAvailability from '../models/ProviderAvailability.js';
import ProviderBlockedSlot from '../models/ProviderBlockedSlot.js';
import ProviderDeletionAudit from '../models/ProviderDeletionAudit.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import ProviderSlotLock from '../models/ProviderSlotLock.js';
import Review from '../models/Review.js';
import Service from '../models/Service.js';
import ServiceCategory from '../models/ServiceCategory.js';
import Subscription from '../models/Subscription.js';
import TrackingEvent from '../models/TrackingEvent.js';
import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { hasOnlyAllowedFields } from '../utils/requestValidation.js';

class ProviderDeletionError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

const idsFrom = (records) => records.map(({ _id }) => _id);

const isConfiguredServicePrice = (service) => (
  service.basePrice > 0 ||
  service.originalPrice > 0 ||
  service.discountPercent > 0 ||
  service.inspectionCharge > 0 ||
  service.priceType === 'Fixed'
);

const uploadIdsFrom = (user, profiles, services) => {
  const values = [
    user.profilePhoto,
    user.idProof,
    ...profiles.flatMap((profile) => Object.values(profile.documents || {})),
    ...services.map((service) => service.profilePhoto),
    ...services.map((service) => service.image),
  ];
  return [...new Set(values
    .filter((value) => typeof value === 'string' && mongoose.isValidObjectId(value))
    .map((value) => value.toString()))]
    .map((id) => new mongoose.Types.ObjectId(id));
};

const sessionExists = async (model, filter, session) => (
  Boolean(await model.exists(filter).session(session))
);

export const deleteAdminProvider = asyncHandler(async (req, res) => {
  const { providerUserId } = req.params;
  if (!mongoose.isValidObjectId(providerUserId)) {
    return res.status(400).json({ success: false, message: 'Select a valid provider account.' });
  }
  if (!hasOnlyAllowedFields(req.body, ['confirmation']) || typeof req.body.confirmation !== 'string') {
    return res.status(400).json({ success: false, message: 'Type the provider name to confirm deletion.' });
  }

  const session = await mongoose.startSession();
  let outcome;
  let verification;
  try {
    await session.withTransaction(async () => {
      const user = await User.findOne({ _id: providerUserId, role: 'provider' })
        .select('_id name profilePhoto idProof serviceCategory')
        .session(session)
        .lean();
      if (!user) {
        outcome = { status: 404, body: { success: false, message: 'Provider account not found.' } };
        return;
      }
      if (req.body.confirmation.trim() !== user.name) {
        outcome = { status: 400, body: { success: false, message: 'Provider name confirmation did not match.' } };
        return;
      }

      const profiles = await Provider.find({ userId: user._id }).select('_id documents').session(session).lean();
      const services = await Service.find({ createdBy: user._id })
        .select('_id basePrice originalPrice discountPercent inspectionCharge priceType profilePhoto image')
        .session(session)
        .lean();
      const providerVerification = await ProviderServiceVerification.findOne({ providerUserId: user._id })
        .select('selectedServiceIds')
        .session(session)
        .lean();
      const allProviders = await User.find({ role: 'provider', _id: { $ne: user._id } }).select('_id').session(session).lean();
      const customers = await User.find({ role: 'customer' }).select('_id').session(session).lean();
      const admins = await User.find({ role: 'admin' }).select('_id').session(session).lean();
      const allServices = await Service.find({}).select('_id').session(session).lean();
      const categories = await ServiceCategory.find({}).select('_id').session(session).lean();
      const profileIds = idsFrom(profiles);
      const serviceIds = idsFrom(services);
      const mappedServiceIds = providerVerification?.selectedServiceIds || [];
      const mappedUnownedServices = mappedServiceIds.length
        ? await Service.find({ _id: { $in: mappedServiceIds }, createdBy: { $ne: user._id } })
          .select('_id')
          .session(session)
          .lean()
        : [];
      const otherProviderMappings = serviceIds.length
        ? await ProviderServiceVerification.find({
          providerUserId: { $ne: user._id },
          selectedServiceIds: { $in: serviceIds },
        }).select('_id').session(session).lean()
        : [];

      if (mappedUnownedServices.length || otherProviderMappings.length) {
        outcome = {
          status: 409,
          body: {
            success: false,
            message: 'A service is shared or mapped outside this provider account. Resolve the service ownership before deleting the provider.',
          },
        };
        return;
      }
      if (services.some(isConfiguredServicePrice)) {
        outcome = {
          status: 409,
          body: {
            success: false,
            message: 'This provider has configured service prices or discounts. Preserve or reassign those services before deleting the provider.',
          },
        };
        return;
      }

      const hasBookings = await sessionExists(Booking, {
        $or: [
          { providerId: { $in: profileIds } },
          { eligibleProviderIds: { $in: profileIds } },
          { rejectedProviderIds: { $in: profileIds } },
          { 'quotationHistory.submittedBy': { $in: profileIds } },
          { serviceId: { $in: serviceIds } },
        ],
      }, session);
      const hasReviews = await sessionExists(
        Review,
        { $or: [{ providerId: { $in: profileIds } }, { serviceId: { $in: serviceIds } }] },
        session
      );
      const hasCommissions = await sessionExists(Commission, { providerId: { $in: profileIds } }, session);
      const hasSubscriptions = await sessionExists(Subscription, { userId: user._id }, session);
      if (hasBookings || hasReviews || hasCommissions || hasSubscriptions) {
        outcome = {
          status: 409,
          body: {
            success: false,
            message: 'This provider has booking, review, commission, or subscription history. Hard deletion is blocked to preserve business records.',
          },
        };
        return;
      }

      const registrationMessage = `${user.name} submitted a ${user.serviceCategory} provider application for review.`;
      const matchingAdminNotifications = await Notification.find({
        type: 'Provider Registration',
        message: registrationMessage,
      }).select('_id').session(session).lean();
      if (matchingAdminNotifications.length > 1) {
        outcome = {
          status: 409,
          body: {
            success: false,
            message: 'Matching provider-registration notifications are ambiguous. Resolve them before deleting this provider.',
          },
        };
        return;
      }

      const db = mongoose.connection.db;
      if (!db) throw new ProviderDeletionError(503, 'MongoDB is not available for provider deletion.');
      const uploadIds = uploadIdsFrom(user, profiles, services);
      const gridFsFiles = db.collection('providerUploads.files');
      const ownedUploads = await gridFsFiles.find({
        $or: [
          { 'metadata.ownerId': user._id.toString() },
          ...(uploadIds.length ? [{ _id: { $in: uploadIds } }] : []),
        ],
      }, { session, projection: { _id: 1 } }).toArray();
      const gridFsIds = idsFrom(ownedUploads);

      if (gridFsIds.length) {
        await db.collection('providerUploads.chunks').deleteMany({ files_id: { $in: gridFsIds } }, { session });
        await gridFsFiles.deleteMany({ _id: { $in: gridFsIds } }, { session });
      }

      const deletedServices = await Service.deleteMany({ createdBy: user._id }, { session });
      const deletedProfiles = await Provider.deleteMany({ userId: user._id }, { session });
      const deletedUser = await User.deleteOne({ _id: user._id, role: 'provider' }, { session });
      if (deletedUser.deletedCount !== 1) {
        throw new ProviderDeletionError(409, 'Provider account changed during deletion. No records were removed.');
      }

      await ProviderServiceVerification.deleteMany({ providerUserId: user._id }, { session });
      await ProviderAvailability.deleteMany({ providerId: { $in: profileIds } }, { session });
      await ProviderBlockedSlot.deleteMany({ providerId: { $in: profileIds } }, { session });
      await ProviderSlotLock.deleteMany({ providerId: { $in: profileIds } }, { session });
      await Notification.deleteMany({ userId: user._id }, { session });
      await Lead.deleteMany({ serviceId: { $in: serviceIds } }, { session });
      await TrackingEvent.deleteMany({ providerId: { $in: serviceIds } }, { session });
      if (matchingAdminNotifications.length) {
        await Notification.updateOne(
          { _id: matchingAdminNotifications[0]._id, type: 'Provider Registration' },
          { $set: { title: 'Provider application removed', message: 'A provider application was removed by an administrator.' } },
          { session }
        );
      }

      const [deletionAudit] = await ProviderDeletionAudit.create([{
        eventId: crypto.randomUUID(),
        providerIdentityHash: crypto.createHash('sha256').update(user._id.toString()).digest('hex'),
        adminId: String(req.user.id),
        deletedProfileCount: deletedProfiles.deletedCount,
        deletedServiceCount: deletedServices.deletedCount,
        deletedUploadCount: gridFsIds.length,
      }], { session });

      verification = {
        providerUserId: user._id,
        profileIds,
        serviceIds,
        gridFsIds,
        otherProviderIds: idsFrom(allProviders),
        customerIds: idsFrom(customers),
        adminIds: idsFrom(admins),
        unrelatedServiceIds: allServices
          .filter(({ _id }) => !serviceIds.some((serviceId) => serviceId.toString() === _id.toString()))
          .map(({ _id }) => _id),
        categoryIds: idsFrom(categories),
        deletedServiceCount: deletedServices.deletedCount,
        deletedProfileCount: deletedProfiles.deletedCount,
        deletedUploadCount: gridFsIds.length,
        anonymizedAdminNotificationCount: matchingAdminNotifications.length,
        deletionAuditId: deletionAudit._id,
      };
    });
  } finally {
    await session.endSession();
  }

  if (outcome) return res.status(outcome.status).json(outcome.body);
  if (!verification) throw new Error('Provider deletion completed without a verification plan.');

  const [
    providerExists,
    linkedProfileCount,
    linkedServiceCount,
    remainingProviderCount,
    preservedProviderCount,
    preservedCustomerCount,
    preservedAdminCount,
    preservedServiceCount,
    preservedCategoryCount,
    remainingUploadCount,
  ] = await Promise.all([
    User.exists({ _id: verification.providerUserId, role: 'provider' }),
    Provider.countDocuments({ userId: verification.providerUserId }),
    Service.countDocuments({ createdBy: verification.providerUserId }),
    User.countDocuments({ role: 'provider' }),
    verification.otherProviderIds.length
      ? User.countDocuments({ _id: { $in: verification.otherProviderIds }, role: 'provider' })
      : 0,
    verification.customerIds.length
      ? User.countDocuments({ _id: { $in: verification.customerIds }, role: 'customer' })
      : 0,
    verification.adminIds.length
      ? User.countDocuments({ _id: { $in: verification.adminIds }, role: 'admin' })
      : 0,
    verification.unrelatedServiceIds.length
      ? Service.countDocuments({ _id: { $in: verification.unrelatedServiceIds } })
      : 0,
    verification.categoryIds.length
      ? ServiceCategory.countDocuments({ _id: { $in: verification.categoryIds } })
      : 0,
    verification.gridFsIds.length
      ? mongoose.connection.db.collection('providerUploads.files').countDocuments({ _id: { $in: verification.gridFsIds } })
      : 0,
  ]);
  if (
    providerExists ||
    linkedProfileCount ||
    linkedServiceCount ||
    preservedProviderCount !== verification.otherProviderIds.length ||
    preservedCustomerCount !== verification.customerIds.length ||
    preservedAdminCount !== verification.adminIds.length ||
    preservedServiceCount !== verification.unrelatedServiceIds.length ||
    preservedCategoryCount !== verification.categoryIds.length ||
    remainingUploadCount
  ) {
    throw new ProviderDeletionError(500, 'Provider deletion was committed, but post-delete verification failed. Check this provider’s account and linked data before retrying.');
  }

  return res.status(200).json({
    success: true,
    message: 'Provider and associated unpriced service records were deleted and verified.',
    deleted: {
      providerAccounts: 1,
      providerProfiles: verification.deletedProfileCount,
      services: verification.deletedServiceCount,
      uploads: verification.deletedUploadCount,
      anonymizedAdminNotifications: verification.anonymizedAdminNotificationCount,
    },
    verification: {
      selectedProviderExists: false,
      linkedProfilesRemaining: linkedProfileCount,
      linkedServicesRemaining: linkedServiceCount,
      unrelatedProvidersPreserved: preservedProviderCount,
      customersPreserved: preservedCustomerCount,
      adminsPreserved: preservedAdminCount,
      unrelatedServicesPreserved: preservedServiceCount,
      serviceCategoriesPreserved: preservedCategoryCount,
      providerUploadsRemaining: remainingUploadCount,
      remainingProviderCount,
      auditRecorded: Boolean(verification.deletionAuditId),
    },
  });
});
