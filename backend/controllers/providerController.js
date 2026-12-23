import mongoose from 'mongoose';
import Provider, { PROVIDER_SERVICE_CATEGORIES } from '../models/Provider.js';
import Service from '../models/Service.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { getProviderReviewStats } from '../services/reviewStats.js';
import { createNotifications } from '../services/notifications.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import { mapLegacyProvider } from '../services/legacyProviderMapper.js';

export const createProviderProfile = asyncHandler(async (req, res) => {
  const {
    serviceCategory,
    experience,
    specialization,
    location,
    serviceLocations,
    availability,
  } = req.body;

  if (!serviceCategory || !location) {
    return res.status(400).json({
      success: false,
      message: 'Service category and location are required',
    });
  }
  if (!PROVIDER_SERVICE_CATEGORIES.includes(serviceCategory)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid service category',
    });
  }

  // Check if provider already exists
  const existingProvider = await Provider.findOne({ userId: req.user.id });
  if (existingProvider) {
    return res.status(400).json({
      success: false,
      message: 'You already have a provider profile',
    });
  }

  const user = await User.findById(req.user.id).select('name phone email');
  if (!user) {
    return res.status(404).json({ success: false, message: 'Provider account not found.' });
  }

  const provider = new Provider({
    userId: user._id,
    serviceCategory,
    experience,
    specialization,
    location,
    serviceLocations: serviceLocations || [location],
    availability,
  });
  await provider.save();

  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  await createNotifications(admins.map(({ _id }) => ({
    userId: _id,
    type: 'Provider Registration',
    title: 'New provider registration',
    message: `${user.name} submitted a ${serviceCategory} provider application for review.`,
  })));

  return res.status(201).json({
    success: true,
    message: 'Provider application submitted for admin review.',
    provider,
  });
});

export const getProviderProfile = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user.id });

  if (!provider) {
    return res.status(404).json({
      success: false,
      message: 'Provider profile not found',
    });
  }

  const stats = await getProviderReviewStats([provider._id]);
  res.status(200).json({
    success: true,
    provider: {
      ...provider.toObject(),
      ...(stats.get(String(provider._id)) || { rating: 0, reviewCount: 0 }),
    },
  });
});

export const getProviderById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const provider = await Provider.findOne({ _id: id, isActive: true, isVerified: true })
    .select('userId serviceCategory experience description specialization location serviceLocations availability rating reviewCount isActive isVerified createdAt')
    .populate('userId', 'name phone')
    .lean();

  if (!provider) {
    const legacyUser = await User.findOne({
      _id: id,
      role: 'provider',
      isActive: true,
      approvalStatus: { $nin: ['Pending', 'Rejected'] },
      }).select('name phone approvalStatus isActive serviceCategory serviceName experience serviceLocation serviceDescription address availableTime createdAt').lean();
    if (!legacyUser) {
      return res.status(404).json({
        success: false,
        message: 'Provider not found',
      });
    }
    const verification = await ProviderServiceVerification.findOne({
      providerUserId: legacyUser._id,
      status: 'approved',
      publicationStatus: 'published',
    }).lean();
    let publishedServices = [];
    if (verification?.selectedServiceIds?.length) {
      publishedServices = await Service.find({
        _id: { $in: verification.selectedServiceIds },
        isActive: true,
      }).select('category description experience serviceLocation address availableTime providerName phone createdBy').lean();
    }
    const legacyProvider = mapLegacyProvider(legacyUser, publishedServices);
    return res.status(200).json({
      success: true,
      provider: {
        ...legacyProvider,
        rating: 0,
        reviewCount: 0,
      },
    });
  }

  const stats = await getProviderReviewStats([provider._id]);
  const reviewStats = stats.get(String(provider._id)) || { rating: 0, reviewCount: 0 };
  res.status(200).json({
    success: true,
    provider: {
      _id: provider._id,
      userId: provider.userId ? {
        _id: provider.userId._id,
        name: provider.userId.name,
        phone: provider.userId.phone,
      } : null,
      serviceCategory: provider.serviceCategory,
      experience: provider.experience,
      description: provider.description,
      specialization: provider.specialization,
      location: provider.location,
      serviceLocations: provider.serviceLocations,
      availability: provider.availability,
      isActive: provider.isActive,
      isVerified: provider.isVerified,
      createdAt: provider.createdAt,
      ...reviewStats,
    },
  });
});

export const updateProviderProfile = asyncHandler(async (req, res) => {
  const {
    experience,
    specialization,
    location,
    serviceLocations,
    availability,
    bankDetails,
    serviceCategory,
  } = req.body;

  if (serviceCategory !== undefined && !PROVIDER_SERVICE_CATEGORIES.includes(serviceCategory)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid service category',
    });
  }

  const updates = { updatedAt: Date.now() };
  for (const [field, value] of Object.entries({
    experience,
    specialization,
    location,
    serviceLocations,
    availability,
    bankDetails,
    serviceCategory,
  })) {
    if (value !== undefined) updates[field] = value;
  }

  const provider = await Provider.findOneAndUpdate(
    { userId: req.user.id },
    updates,
    { returnDocument: 'after', runValidators: true }
  );

  if (!provider) {
    return res.status(404).json({
      success: false,
      message: 'Provider profile not found',
    });
  }

  res.status(200).json({
    success: true,
    message: 'Provider profile updated successfully',
    provider,
  });
});

export const getProviderBookings = asyncHandler(async (req, res) => {
  const { status } = req.query;

  const provider = await Provider.findOne({ userId: req.user.id });

  if (!provider) {
    return res.status(404).json({
      success: false,
      message: 'Provider profile not found',
    });
  }

  if (!provider.isActive || !provider.isVerified) {
    return res.status(403).json({ success: false, message: 'Provider account is not approved for booking requests.' });
  }

  const filter = {
    $or: [
      { providerId: provider._id },
      {
        status: 'Pending',
        eligibleProviderIds: provider._id,
        rejectedProviderIds: { $ne: provider._id },
      },
    ],
  };
  if (status) filter.status = status;

  const bookings = await Booking.find(filter)
    .populate('customerId', 'name phone email address')
    .populate('serviceId', 'name category')
    .sort({ createdAt: -1 })
    .lean();
  const safeBookings = bookings.map((booking) => {
    if (String(booking.providerId || '') === String(provider._id)) return booking;
    if (booking.customerId) {
      delete booking.customerId.phone;
      delete booking.customerId.email;
    }
    if (booking.customerDetails) {
      delete booking.customerDetails.phone;
      delete booking.customerDetails.email;
    }
    return booking;
  });

  res.status(200).json({
    success: true,
    count: safeBookings.length,
    bookings: safeBookings,
  });
});

export const acceptBooking = asyncHandler(async (req, res) => {
  const { bookingId } = req.body;
  if (!mongoose.isValidObjectId(bookingId)) {
    return res.status(400).json({ success: false, message: 'A valid booking ID is required.' });
  }

  const provider = await Provider.findOne({ userId: req.user.id });

  if (!provider) {
    return res.status(404).json({
      success: false,
      message: 'Provider profile not found',
    });
  }

  if (!provider.isActive || !provider.isVerified) {
    return res.status(403).json({ success: false, message: 'Provider account is not approved to accept bookings.' });
  }

  let booking;
  try {
    booking = await Booking.findOneAndUpdate(
      {
        _id: bookingId,
        status: 'Pending',
        providerId: null,
        eligibleProviderIds: provider._id,
        rejectedProviderIds: { $ne: provider._id },
      },
      { $set: { providerId: provider._id, status: 'Provider Assigned', slotReserved: true } },
      { returnDocument: 'after', runValidators: true }
    );
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'That provider time slot has already been accepted.' });
    }
    throw error;
  }
  if (!booking) {
    return res.status(409).json({ success: false, message: 'This request is no longer available to accept.' });
  }
  await createNotifications([{
    userId: booking.customerId,
    type: 'Booking Confirmed',
    title: 'Provider accepted your request',
    message: `A provider accepted booking ${booking.bookingId}.`,
    bookingId: booking._id,
  }]);

  res.status(200).json({
    success: true,
    message: 'Booking accepted successfully',
    booking,
  });
});

export const rejectBooking = asyncHandler(async (req, res) => {
  const { bookingId } = req.body;
  if (!mongoose.isValidObjectId(bookingId)) {
    return res.status(400).json({ success: false, message: 'A valid booking ID is required.' });
  }

  const provider = await Provider.findOne({ userId: req.user.id });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found.' });
  if (!provider.isActive || !provider.isVerified) {
    return res.status(403).json({ success: false, message: 'Provider account is not approved to manage bookings.' });
  }

  const existing = await Booking.findById(bookingId);
  const isPendingRequest = existing?.status === 'Pending' &&
    (existing.eligibleProviderIds || []).some((id) => String(id) === String(provider._id));
  const isAssignedRequest = existing?.providerId &&
    String(existing.providerId) === String(provider._id) &&
    existing.status === 'Provider Assigned';
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Booking not found.' });
  }
  if (!isPendingRequest && !isAssignedRequest) {
    return res.status(409).json({ success: false, message: 'This request cannot be rejected in its current state.' });
  }

  const filter = isPendingRequest
    ? { _id: bookingId, status: 'Pending', eligibleProviderIds: provider._id, rejectedProviderIds: { $ne: provider._id } }
    : { _id: bookingId, providerId: provider._id, status: 'Provider Assigned' };
  const update = isPendingRequest
    ? { $addToSet: { rejectedProviderIds: provider._id } }
    : {
      $set: { providerId: null, status: 'Pending', slotReserved: false },
      $addToSet: { rejectedProviderIds: provider._id },
    };
  const booking = await Booking.findOneAndUpdate(filter, update, { returnDocument: 'after', runValidators: true });
  if (!booking) {
    return res.status(409).json({ success: false, message: 'This request was already updated.' });
  }

  await createNotifications([{
    userId: booking.customerId,
    type: 'Provider Rejected',
    title: 'Provider declined your request',
    message: `A provider declined booking ${booking.bookingId}. Your request remains open for other eligible providers.`,
    bookingId: booking._id,
  }]);

  return res.status(200).json({
    success: true,
    message: 'Booking rejected',
    booking,
  });
});

export const updateProviderBookingStatus = asyncHandler(async (req, res) => {
  const { bookingId } = req.params;
  const { status } = req.body || {};
  if (!mongoose.isValidObjectId(bookingId)) {
    return res.status(400).json({ success: false, message: 'Booking ID is invalid.' });
  }
  const transitions = {
    'On The Way': { from: 'Provider Assigned', notificationType: 'Provider On The Way', title: 'Provider is on the way' },
    'Service Started': { from: 'On The Way', notificationType: 'Service Started', title: 'Service started' },
    Completed: { from: 'Service Started', notificationType: 'Service Completed', title: 'Service completed' },
  };
  const transition = transitions[status];
  if (!transition) return res.status(400).json({ success: false, message: 'Select a valid next booking status.' });

  const provider = await Provider.findOne({ userId: req.user.id });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found.' });
  if (!provider.isActive || !provider.isVerified) {
    return res.status(403).json({ success: false, message: 'Provider account is not approved to update bookings.' });
  }

  const update = { status };
  if (status === 'Completed') {
    update.completedAt = new Date();
    update.activeSlot = false;
    update.slotReserved = false;
  }
  const booking = await Booking.findOneAndUpdate(
    { _id: bookingId, providerId: provider._id, status: transition.from },
    { $set: update },
    { returnDocument: 'after', runValidators: true }
  );
  if (!booking) return res.status(409).json({ success: false, message: 'Booking ownership or status has changed.' });

  await createNotifications([{
    userId: booking.customerId,
    type: transition.notificationType,
    title: transition.title,
    message: `Booking ${booking.bookingId} status: ${status}.`,
    bookingId: booking._id,
  }]);
  return res.status(200).json({ success: true, message: 'Booking status updated.', booking });
});

export const getAllProviders = asyncHandler(async (req, res) => {
  const { serviceCategory, location } = req.query;
  const profileFilter = { isActive: true, isVerified: true };

  if (serviceCategory) profileFilter.serviceCategory = serviceCategory;
  if (location) {
    profileFilter.$or = [
      { location },
      { serviceLocations: location },
    ];
  }

  const [profiles, legacyUsers, verifications] = await Promise.all([
    Provider.find(profileFilter)
      .select('userId serviceCategory experience description specialization location serviceLocations availability isActive isVerified createdAt')
      .populate('userId', 'name phone approvalStatus isActive')
      .sort({ createdAt: -1 })
      .lean(),
    User.find({
      role: 'provider',
      isActive: true,
      approvalStatus: { $nin: ['Pending', 'Rejected'] },
    })
      .select('name phone approvalStatus isActive serviceCategory serviceName experience serviceLocation serviceDescription address availableTime createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    ProviderServiceVerification.find({
      status: 'approved',
      publicationStatus: 'published',
    }).lean(),
  ]);
  const verificationByUser = new Map(
    verifications.map((verification) => [verification.providerUserId.toString(), verification])
  );
  const publishedServiceIds = [
    ...new Set(verifications.flatMap((verification) => verification.selectedServiceIds.map((id) => id.toString()))),
  ];
  const publishedServices = publishedServiceIds.length
    ? await Service.find({
      _id: { $in: publishedServiceIds },
      isActive: true,
      isDeleted: { $ne: true },
    }).select('name category description basePrice image estimatedTime serviceLocation availableTime address experience providerName phone createdBy').lean()
    : [];
  const publishedServiceById = new Map(publishedServices.map((service) => [service._id.toString(), service]));
  const providerUserIds = [
    ...new Set([
      ...profiles.map((provider) => provider.userId?._id?.toString() || provider.userId?.toString()),
    ].filter(Boolean)),
  ];
  const bookableProviderUserIds = new Set(providerUserIds);
  const works = providerUserIds.length
    ? await Service.find({
      createdBy: { $in: providerUserIds },
      isActive: true,
      isDeleted: { $ne: true },
      basePrice: { $gt: 0 },
    })
      .select('name category description basePrice image estimatedTime serviceLocation availableTime createdBy')
      .sort({ createdAt: 1 })
      .lean()
    : [];
  const worksByUser = new Map();
  works.forEach((work) => {
    const ownerId = work.createdBy?.toString();
    if (!ownerId) return;
    const ownerWorks = worksByUser.get(ownerId) || [];
    ownerWorks.push({
      _id: work._id,
      name: work.name,
      category: work.category,
      description: work.description,
      basePrice: work.basePrice,
      image: work.image,
      estimatedTime: work.estimatedTime,
      serviceLocation: work.serviceLocation,
      availableTime: work.availableTime,
    });
    worksByUser.set(ownerId, ownerWorks);
  });
  verifications.forEach((verification) => {
    const ownerId = verification.providerUserId.toString();
    if (!bookableProviderUserIds.has(ownerId)) return;
    const ownerWorks = worksByUser.get(ownerId) || [];
    verification.selectedServiceIds.forEach((serviceId) => {
      const service = publishedServiceById.get(serviceId.toString());
      if (
        !service ||
        !service.name ||
        Number(service.basePrice) <= 0 ||
        (service.createdBy && service.createdBy.toString() !== ownerId) ||
        ownerWorks.some((work) => work._id.toString() === service._id.toString())
      ) return;
      ownerWorks.push({
        _id: service._id,
        name: service.name,
        category: service.category,
        description: service.description,
        basePrice: service.basePrice,
        image: service.image,
        estimatedTime: service.estimatedTime,
        serviceLocation: service.serviceLocation,
        availableTime: service.availableTime,
      });
    });
    worksByUser.set(ownerId, ownerWorks);
  });

  const profileUserIds = new Set();
  const reviewedProfiles = profiles
    .filter((provider) => {
      const linkedUser = provider.userId;
      if (linkedUser && (
        linkedUser.isActive === false ||
        ['Pending', 'Rejected'].includes(linkedUser.approvalStatus)
      )) return false;
      const userId = linkedUser?._id?.toString();
      if (userId) {
        if (profileUserIds.has(userId)) return false;
        profileUserIds.add(userId);
      }
      return true;
    })
    .map((provider) => ({
      _id: provider._id,
      userId: provider.userId ? {
        _id: provider.userId._id,
        name: provider.userId.name,
        phone: provider.userId.phone,
      } : null,
      approvalStatus: provider.userId?.approvalStatus ?? 'Approved',
      serviceCategory: provider.serviceCategory,
      experience: provider.experience,
      description: provider.description,
      specialization: provider.specialization,
      location: provider.location,
      serviceLocations: provider.serviceLocations,
      availability: provider.availability,
      works: worksByUser.get(provider.userId?._id?.toString()) || [],
      isActive: provider.isActive,
      isVerified: provider.isVerified,
      registrationSource: 'Provider profile',
      createdAt: provider.createdAt,
    }));

  const legacyProviders = legacyUsers
    .filter((user) => (
      user.isActive === true &&
      !['Pending', 'Rejected'].includes(user.approvalStatus) &&
      !profileUserIds.has(user._id.toString())
    ))
    .map((user) => {
      const verification = verificationByUser.get(user._id.toString());
      const selected = verification
        ? verification.selectedServiceIds
          .map((id) => publishedServiceById.get(id.toString()))
          .filter(Boolean)
        : [];
      const primary = selected.length === 1
        ? selected[0]
        : selected.find((service) => verification.primaryServiceId?.toString() === service._id.toString()) || null;
      const mapped = mapLegacyProvider(user, primary ? [primary] : []);
      return {
        ...mapped,
        works: worksByUser.get(user._id.toString()) || [],
        isVerified: false,
        manualVerificationStatus: verification ? 'approved' : 'unverified',
        publishedServiceIds: selected.map((service) => service._id),
      };
    });

  const merged = [...reviewedProfiles, ...legacyProviders]
    .filter((provider) => {
      if (serviceCategory && provider.serviceCategory !== serviceCategory) return false;
      if (location) {
        const locations = [provider.location, ...(provider.serviceLocations || [])];
        if (!locations.includes(location)) return false;
      }
      return true;
    })
    .sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0));

  const stats = await getProviderReviewStats(merged.map((provider) => provider._id));
  const reviewedProviders = merged.map((provider) => ({
    ...provider,
    ...(stats.get(String(provider._id)) || { rating: 0, reviewCount: 0 }),
  }));

  res.status(200).json({
    success: true,
    count: reviewedProviders.length,
    providers: reviewedProviders,
  });
});
