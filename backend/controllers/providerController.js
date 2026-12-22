import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import Provider, { PROVIDER_SERVICE_CATEGORIES } from '../models/Provider.js';
import Service from '../models/Service.js';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { getProviderReviewStats } from '../services/reviewStats.js';
import { createNotifications } from '../services/notifications.js';
import {
  CashfreeApiError,
  CashfreeConfigurationError,
  PROVIDER_REGISTRATION_FEE,
  createEasySplitVendor,
  getEasySplitVendor,
} from '../services/cashfree.js';
import { createProviderRegistrationPayment } from '../services/providerRegistrationPayment.js';
import { isProviderRegistrationPaymentSatisfied } from '../services/providerPaymentEligibility.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import { mapLegacyProvider } from '../services/legacyProviderMapper.js';
import ProviderAvailability from '../models/ProviderAvailability.js';
import ProviderBlockedSlot from '../models/ProviderBlockedSlot.js';
import Commission from '../models/Commission.js';
import { findEligibleProviders } from '../services/bookingEligibility.js';
import ProviderSlotLock from '../models/ProviderSlotLock.js';
import ServiceCategory from '../models/ServiceCategory.js';
import Payment from '../models/Payment.js';
import { publicServiceFilter } from '../services/serviceVisibility.js';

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
  const dynamicCategory = PROVIDER_SERVICE_CATEGORIES.includes(serviceCategory)
    ? false
    : await ServiceCategory.exists({ name: serviceCategory, isActive: true });
  if (!PROVIDER_SERVICE_CATEGORIES.includes(serviceCategory) && !dynamicCategory) {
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
    registrationPaymentStatus: 'Pending',
  });
  let registration;
  let paymentLink;
  try {
    await provider.save();
    ({ registration, paymentLink } = await createProviderRegistrationPayment({
      userId: user._id,
      providerId: provider._id,
      customer: user,
    }));
  } catch (error) {
    await Provider.deleteOne({ _id: provider._id });
    if (error instanceof CashfreeConfigurationError || error instanceof CashfreeApiError) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    throw error;
  }

  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  await createNotifications(admins.map(({ _id }) => ({
    userId: _id,
    type: 'Provider Registration',
    title: 'New provider registration',
    message: `${user.name} registered for ${serviceCategory}; payment is pending verification.`,
  })));

  return res.status(201).json({
    success: true,
    message: 'Continue to Cashfree to pay the ₹1,000 provider registration fee. Admin approval follows payment verification.',
    provider,
    payment: {
      amount: PROVIDER_REGISTRATION_FEE,
      currency: 'INR',
      status: registration.paymentStatus,
      paymentUrl: paymentLink.paymentUrl,
    },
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
      publishedServices = await Service.find(publicServiceFilter({
        _id: { $in: verification.selectedServiceIds },
      })).select('category description experience serviceLocation address availableTime providerName phone createdBy').lean();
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
    documents,
    serviceCategory,
  } = req.body;

  const dynamicCategory = serviceCategory === undefined
    ? false
    : PROVIDER_SERVICE_CATEGORIES.includes(serviceCategory)
      ? false
      : await ServiceCategory.exists({ name: serviceCategory, isActive: true });
  if (serviceCategory !== undefined && !PROVIDER_SERVICE_CATEGORIES.includes(serviceCategory) && !dynamicCategory) {
    return res.status(400).json({
      success: false,
      message: 'Invalid service category',
    });
  }

  const providerBeforeUpdate = await Provider.findOne({ userId: req.user.id });
  if (!providerBeforeUpdate) {
    return res.status(404).json({
      success: false,
      message: 'Provider profile not found',
    });
  }
  if (providerBeforeUpdate.cashfreeVendorId && (bankDetails !== undefined || documents !== undefined)) {
    return res.status(409).json({
      success: false,
      message: 'Cashfree payout details are locked after vendor onboarding. Contact support to update them.',
    });
  }
  if (bankDetails !== undefined && (!bankDetails || typeof bankDetails !== 'object' || Array.isArray(bankDetails))) {
    return res.status(400).json({ success: false, message: 'Bank or UPI details must be an object.' });
  }
  if (documents !== undefined && (!documents || typeof documents !== 'object' || Array.isArray(documents))) {
    return res.status(400).json({ success: false, message: 'Provider KYC details must be an object.' });
  }
  for (const [field, value] of Object.entries({ ...(bankDetails || {}), ...(documents || {}) })) {
    if (typeof value !== 'string' || value.length > 100) {
      return res.status(400).json({ success: false, message: `Invalid provider payout field: ${field}.` });
    }
  }

  const updates = { updatedAt: Date.now() };
  for (const [field, value] of Object.entries({
    experience,
    specialization,
    location,
    serviceLocations,
    availability,
    bankDetails,
    documents,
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

export const onboardCashfreeVendor = asyncHandler(async (req, res) => {
  if (process.env.CASHFREE_EASY_SPLIT_ENABLED !== 'true') {
    return res.status(503).json({
      success: false,
      message: 'Cashfree Easy Split is disabled until merchant account access is configured.',
    });
  }

  const provider = await Provider.findOne({ userId: req.user.id }).select('+cashfreeVendorIdempotencyKey');
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found.' });
  const user = await User.findById(req.user.id).select('name email phone approvalStatus isActive');
  if (!user || !user.isActive || user.approvalStatus !== 'Approved' ||
      !provider.isActive || !provider.isVerified || !isProviderRegistrationPaymentSatisfied(provider)) {
    return res.status(403).json({ success: false, message: 'Only active, approved providers can be onboarded for settlement.' });
  }

  const pan = provider.documents?.pan?.trim().toUpperCase();
  const hasAddressProof = /^\d{12}$/.test(provider.documents?.aadhar || '') ||
    Boolean(provider.documents?.license?.trim()) ||
    Boolean(provider.documents?.passport?.trim()) ||
    Boolean(provider.documents?.voterId?.trim());
  const accountNumber = provider.bankDetails?.accountNumber?.trim();
  const ifsc = provider.bankDetails?.ifsc?.trim().toUpperCase();
  const upiVpa = provider.bankDetails?.upiVpa?.trim();
  const hasBank = Boolean(accountNumber || ifsc || provider.bankDetails?.accountHolderName);
  const hasUpi = Boolean(upiVpa);

  if (!pan || !/^[A-Z]{5}\d{4}[A-Z]$/.test(pan) || !hasAddressProof) {
    return res.status(400).json({
      success: false,
      message: 'Cashfree requires a valid PAN and one address proof (Aadhaar, driving licence, passport, or voter ID).',
    });
  }
  if (hasBank === hasUpi ||
      (hasBank && (!/^\d{9,18}$/.test(accountNumber || '') ||
        !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc || '') ||
        !provider.bankDetails?.accountHolderName?.trim())) ||
      (hasUpi && !/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+$/.test(upiVpa))) {
    return res.status(400).json({
      success: false,
      message: 'Provide either a complete bank account (name, account number, IFSC) or a valid UPI VPA.',
    });
  }

  const vendorId = provider.cashfreeVendorId || `ocs_vendor_${provider._id}`;
  let idempotencyKey = provider.cashfreeVendorIdempotencyKey;
  if (!idempotencyKey) {
    idempotencyKey = randomUUID();
    const claimed = await Provider.findOneAndUpdate(
      { _id: provider._id, cashfreeVendorId: { $in: ['', null] } },
      {
        $set: {
          cashfreeVendorId: vendorId,
          cashfreeVendorIdempotencyKey: idempotencyKey,
          cashfreeVendorStatus: 'Pending',
        },
      },
      { returnDocument: 'after' }
    ).select('+cashfreeVendorIdempotencyKey');
    if (!claimed) {
      const latest = await Provider.findById(provider._id).select('+cashfreeVendorIdempotencyKey');
      if (!latest?.cashfreeVendorIdempotencyKey) {
        return res.status(409).json({ success: false, message: 'Vendor onboarding is already being prepared. Try again shortly.' });
      }
      idempotencyKey = latest.cashfreeVendorIdempotencyKey;
    }
  } else if (!provider.cashfreeVendorId) {
    await Provider.updateOne(
      { _id: provider._id, cashfreeVendorId: { $in: ['', null] } },
      { $set: { cashfreeVendorId: vendorId, cashfreeVendorStatus: 'Pending' } }
    );
  }

  const kycDetails = {
    account_type: 'INDIVIDUAL',
    pan,
    ...( /^\d{12}$/.test(provider.documents?.aadhar || '')
      ? { uidai: Number(provider.documents.aadhar) }
      : {}),
    ...(provider.documents?.passport ? { passport_number: provider.documents.passport.trim() } : {}),
    ...(provider.documents?.license ? { driving_license: provider.documents.license.trim() } : {}),
    ...(provider.documents?.voterId ? { voter_id: provider.documents.voterId.trim() } : {}),
  };
  const result = await createEasySplitVendor({
    vendorId,
    name: user.name,
    email: user.email,
    phone: user.phone,
    bank: hasBank ? {
      account_number: accountNumber,
      account_holder: provider.bankDetails.accountHolderName.trim(),
      ifsc,
    } : undefined,
    upi: hasUpi ? { vpa: upiVpa, account_holder: provider.bankDetails.accountHolderName?.trim() || user.name } : undefined,
    kycDetails,
    idempotencyKey,
  });
  const cashfreeVendorStatus = result.status === 'ACTIVE'
    ? 'Active'
    : result.status === 'BLOCKED'
      ? 'Blocked'
      : result.status === 'REJECTED'
        ? 'Rejected'
        : 'Pending';
  await Provider.updateOne(
    { _id: provider._id, cashfreeVendorId: vendorId },
    { $set: { cashfreeVendorStatus, cashfreeVendorUpdatedAt: new Date() } }
  );

  return res.status(200).json({
    success: true,
    vendorId,
    status: cashfreeVendorStatus,
    message: cashfreeVendorStatus === 'Active'
      ? 'Cashfree vendor account is active for settlements.'
      : `Cashfree vendor onboarding status: ${cashfreeVendorStatus}.`,
  });
});

export const refreshCashfreeVendorStatus = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user.id }).select('cashfreeVendorId');
  if (!provider?.cashfreeVendorId) {
    return res.status(404).json({ success: false, message: 'Cashfree vendor is not registered.' });
  }
  const vendor = await getEasySplitVendor(provider.cashfreeVendorId);
  const status = vendor.status === 'ACTIVE'
    ? 'Active'
    : vendor.status === 'BLOCKED'
      ? 'Blocked'
      : vendor.status === 'REJECTED'
        ? 'Rejected'
        : 'Pending';
  await Provider.updateOne(
    { _id: provider._id },
    { $set: { cashfreeVendorStatus: status, cashfreeVendorUpdatedAt: new Date() } }
  );
  return res.status(200).json({ success: true, vendorId: provider.cashfreeVendorId, status });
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

  if (!provider.isActive || !provider.isVerified || !isProviderRegistrationPaymentSatisfied(provider)) {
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
    .populate('serviceId', 'name category priceType')
    .sort({ createdAt: -1 })
    .lean();
  const safeBookings = bookings.map((booking) => {
    if (String(booking.providerId || '') === String(provider._id)) return booking;
    if (booking.customerId) {
      delete booking.customerId.phone;
      delete booking.customerId.email;
      delete booking.customerId.address;
    }
    if (booking.customerDetails) {
      delete booking.customerDetails.phone;
      delete booking.customerDetails.email;
    }
    if (booking.location) {
      delete booking.location.street;
      delete booking.location.pincode;
      delete booking.location.landmark;
    }
    return booking;
  });

  res.status(200).json({
    success: true,
    count: safeBookings.length,
    bookings: safeBookings,
  });
});

const reservationBuckets = (startMinute, durationMinutes) => {
  const firstBucket = Math.floor(startMinute / 5) * 5;
  const finalBucket = Math.ceil((startMinute + durationMinutes) / 5) * 5;
  const buckets = [];
  for (let minute = firstBucket; minute < finalBucket; minute += 5) buckets.push(minute);
  return buckets;
};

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

  if (!provider.isActive || !provider.isVerified || !isProviderRegistrationPaymentSatisfied(provider)) {
    return res.status(403).json({ success: false, message: 'Provider account is not approved to accept bookings.' });
  }

  let booking;
  let slotUnavailable = false;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const requestFilter = {
        _id: bookingId,
        status: 'Pending',
        providerId: null,
        eligibleProviderIds: provider._id,
        rejectedProviderIds: { $ne: provider._id },
      };
      const request = await Booking.findOne(requestFilter).session(session);
      if (!request) return;
      const service = await Service.findById(request.serviceId).select('durationMinutes').session(session);
      const availability = await ProviderAvailability.findOne({ providerId: provider._id }).session(session);
      const durationMinutes = Math.max(service?.durationMinutes || 60, availability?.durationMinutes || 60);
      const startMinute = timeToMinutes(request.timeSlot);
      const dateValue = request.date.toISOString().slice(0, 10);
      const day = availability?.schedule?.[kolkataWeekday(dateValue)];
      const shiftStart = timeToMinutes(day?.start);
      const shiftEnd = timeToMinutes(day?.end);
      const blockedSlot = await ProviderBlockedSlot.exists({
        providerId: provider._id,
        date: request.date,
        $or: [{ timeSlot: '' }, { timeSlot: request.timeSlot }],
      }).session(session);
      const overlapsBreak = (day?.breaks || []).some((breakItem) => {
        const breakStart = timeToMinutes(breakItem.start);
        const breakEnd = timeToMinutes(breakItem.end);
        return breakStart !== null && breakEnd !== null &&
          startMinute < breakEnd && startMinute + durationMinutes > breakStart;
      });
      if (startMinute === null || availability?.temporarilyDisabled || !day?.available ||
          shiftStart === null || shiftEnd === null || startMinute < shiftStart ||
          startMinute + durationMinutes > shiftEnd || overlapsBreak || blockedSlot) {
        slotUnavailable = true;
        return;
      }
      const locks = reservationBuckets(startMinute, durationMinutes).map((bucketMinute) => ({
        providerId: provider._id,
        date: request.date,
        bucketMinute,
        bookingId: request._id,
      }));
      booking = await Booking.findOneAndUpdate(
        requestFilter,
        { $set: { providerId: provider._id, status: 'Accepted', slotReserved: true } },
        { returnDocument: 'after', runValidators: true, session }
      );
      if (booking) await ProviderSlotLock.insertMany(locks, { session, ordered: true });
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'That provider time slot overlaps an accepted booking.' });
    }
    throw error;
  } finally {
    await session.endSession();
  }
  if (!booking) {
    if (slotUnavailable) {
      return res.status(409).json({ success: false, message: 'Your availability changed; this request no longer fits your schedule.' });
    }
    return res.status(409).json({ success: false, message: 'This request is no longer available to accept.' });
  }
  await createNotifications([{
    userId: booking.customerId,
    type: 'Booking Confirmed',
    title: 'Provider accepted your request',
    message: `A provider accepted booking ${booking.bookingId}.`,
    bookingId: booking._id,
  }, ...(await Provider.find({
    _id: { $in: booking.eligibleProviderIds, $ne: provider._id },
  }).select('userId')).map(({ userId }) => ({
    userId,
    type: 'Booking Assigned',
    title: 'Request assigned to another provider',
    message: `Booking ${booking.bookingId} is no longer available.`,
    bookingId: booking._id,
  }))]);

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
  if (!provider.isActive || !provider.isVerified || !isProviderRegistrationPaymentSatisfied(provider)) {
    return res.status(403).json({ success: false, message: 'Provider account is not approved to manage bookings.' });
  }

  const existing = await Booking.findById(bookingId);
  const isPendingRequest = existing?.status === 'Pending' &&
    (existing.eligibleProviderIds || []).some((id) => String(id) === String(provider._id));
  const isAssignedRequest = existing?.providerId &&
    String(existing.providerId) === String(provider._id) &&
    ['Accepted', 'Provider Assigned'].includes(existing.status);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Booking not found.' });
  }
  if (!isPendingRequest && !isAssignedRequest) {
    return res.status(409).json({ success: false, message: 'This request cannot be rejected in its current state.' });
  }

  const filter = isPendingRequest
    ? { _id: bookingId, status: 'Pending', eligibleProviderIds: provider._id, rejectedProviderIds: { $ne: provider._id } }
    : { _id: bookingId, providerId: provider._id, status: existing.status };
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
  if (isAssignedRequest) await ProviderSlotLock.deleteMany({ bookingId: booking._id });
  let finalBooking = booking;
  const refreshed = await Booking.findById(booking._id).select('status eligibleProviderIds rejectedProviderIds');
  if (refreshed?.status === 'Pending' &&
      refreshed.eligibleProviderIds.length > 0 &&
      refreshed.eligibleProviderIds.every((eligibleId) =>
        refreshed.rejectedProviderIds.some((rejectedId) => String(rejectedId) === String(eligibleId)))) {
    finalBooking = await Booking.findOneAndUpdate(
      { _id: booking._id, status: 'Pending' },
      { $set: { status: 'Rejected', activeSlot: false } },
      { returnDocument: 'after', runValidators: true }
    ) || booking;
  }

  await createNotifications([{
    userId: finalBooking.customerId,
    type: 'Provider Rejected',
    title: 'Provider declined your request',
    message: finalBooking.status === 'Rejected'
      ? `All eligible providers declined booking ${booking.bookingId}. Please choose another time.`
      : `A provider declined booking ${booking.bookingId}. Your request remains open for other eligible providers.`,
    bookingId: finalBooking._id,
  }]);

  return res.status(200).json({
    success: true,
    message: 'Booking rejected',
    booking: finalBooking,
  });
});

export const updateProviderBookingStatus = asyncHandler(async (req, res) => {
  const { bookingId } = req.params;
  const { status } = req.body || {};
  if (!mongoose.isValidObjectId(bookingId)) {
    return res.status(400).json({ success: false, message: 'Booking ID is invalid.' });
  }
  const transitions = {
    'On The Way': { from: ['Accepted', 'Provider Assigned'], notificationType: 'Provider On The Way', title: 'Provider is on the way' },
    'Service Started': { from: 'On The Way', notificationType: 'Service Started', title: 'Service started' },
    Completed: { from: 'Service Started', notificationType: 'Service Completed', title: 'Service completed' },
  };
  const transition = transitions[status];
  if (!transition) return res.status(400).json({ success: false, message: 'Select a valid next booking status.' });

  const provider = await Provider.findOne({ userId: req.user.id });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found.' });
  if (!provider.isActive || !provider.isVerified || !isProviderRegistrationPaymentSatisfied(provider)) {
    return res.status(403).json({ success: false, message: 'Provider account is not approved to update bookings.' });
  }

  const update = { status };
  if (status === 'Completed') {
    update.completedAt = new Date();
    update.activeSlot = false;
    update.slotReserved = false;
  }
  let booking;
  if (status === 'Completed') {
    const commissionRate = Number(booking.commissionRate ?? process.env.PLATFORM_COMMISSION_PERCENT ?? 10);
    if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
      return res.status(503).json({ success: false, message: 'Platform commission is not configured correctly.' });
    }
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        booking = await Booking.findOneAndUpdate(
          { _id: bookingId, providerId: provider._id, status: Array.isArray(transition.from) ? { $in: transition.from } : transition.from },
          { $set: update },
          { returnDocument: 'after', runValidators: true, session }
        );
        if (!booking) return;
        const bookingAmount = Number(booking.finalAmount || booking.serviceAmount || 0);
        const platformCommission = Math.round((bookingAmount * commissionRate / 100) * 100) / 100;
        const providerEarnings = Math.round((bookingAmount - platformCommission) * 100) / 100;
        const onlinePayment = await Payment.findOne({
          bookingId: booking._id,
          paymentMethod: 'Online Payment',
          easySplitStatus: 'Split',
        }).session(session);
        await Commission.findOneAndUpdate(
          { bookingId: booking._id },
          {
            $setOnInsert: {
              bookingId: booking._id,
              providerId: provider._id,
              customerId: booking.customerId,
              bookingAmount,
              commissionRate,
              platformCommission,
              providerEarnings,
              paymentStatus: booking.paymentStatus === 'Paid' ? 'Paid' : 'Pending',
              settlementStatus: onlinePayment ? 'Split' : 'Pending',
            },
          },
          { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, session }
        );
        await ProviderSlotLock.deleteMany({ bookingId: booking._id }, { session });
      });
    } finally {
      await session.endSession();
    }
  } else {
    booking = await Booking.findOneAndUpdate(
      { _id: bookingId, providerId: provider._id, status: Array.isArray(transition.from) ? { $in: transition.from } : transition.from },
      { $set: update },
      { returnDocument: 'after', runValidators: true }
    );
  }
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

const timeToMinutes = (value) => {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};

const minutesToTime = (minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const kolkataWeekday = (dateValue) => new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  weekday: 'long',
}).format(new Date(`${dateValue}T12:00:00+05:30`)).toLowerCase();

export const getProviderAvailability = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user.id });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found.' });
  const availability = await ProviderAvailability.findOne({ providerId: provider._id }).lean();
  res.status(200).json({ success: true, availability: availability || null });
});

export const getProviderEarnings = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user.id }).select('_id');
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found.' });
  const commissions = await Commission.find({ providerId: provider._id })
    .populate('bookingId', 'bookingId serviceName date')
    .sort({ createdAt: -1 })
    .lean();
  const totals = commissions.reduce((result, commission) => ({
    bookingAmount: result.bookingAmount + commission.bookingAmount,
    providerEarnings: result.providerEarnings + commission.providerEarnings,
    platformCommission: result.platformCommission + commission.platformCommission,
  }), { bookingAmount: 0, providerEarnings: 0, platformCommission: 0 });
  res.status(200).json({ success: true, totals, commissions });
});

export const updateProviderAvailability = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user.id });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found.' });
  if (!provider.isActive || !provider.isVerified) {
    return res.status(403).json({ success: false, message: 'Provider account must be approved before setting availability.' });
  }

  const { schedule, durationMinutes, slotIntervalMinutes, temporarilyDisabled } = req.body || {};
  if (!schedule || typeof schedule !== 'object') {
    return res.status(400).json({ success: false, message: 'A weekly schedule is required.' });
  }
  const allowedDays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const normalized = {};
  for (const day of allowedDays) {
    const dayValue = schedule[day] || {};
    const start = typeof dayValue.start === 'string' ? dayValue.start : '';
    const end = typeof dayValue.end === 'string' ? dayValue.end : '';
    const available = dayValue.available === true;
    if (available && (timeToMinutes(start) === null || timeToMinutes(end) === null || timeToMinutes(end) <= timeToMinutes(start))) {
      return res.status(400).json({ success: false, message: `Enter a valid start and end time for ${day}.` });
    }
    const breaks = Array.isArray(dayValue.breaks) ? dayValue.breaks : [];
    const normalizedBreaks = [];
    for (const breakItem of breaks) {
      if (typeof breakItem?.start !== 'string' || typeof breakItem?.end !== 'string') {
        return res.status(400).json({ success: false, message: `Invalid break time for ${day}.` });
      }
      const breakStart = timeToMinutes(breakItem.start);
      const breakEnd = timeToMinutes(breakItem.end);
      if (breakStart === null || breakEnd === null || breakEnd <= breakStart) {
        return res.status(400).json({ success: false, message: `Invalid break time for ${day}.` });
      }
      normalizedBreaks.push({ start: breakItem.start, end: breakItem.end });
    }
    normalized[day] = { available, start, end, breaks: normalizedBreaks };
  }

  const duration = Number(durationMinutes);
  const interval = Number(slotIntervalMinutes);
  if (!Number.isInteger(duration) || duration < 15 || duration > 480 ||
      !Number.isInteger(interval) || interval < 15 || interval > 240) {
    return res.status(400).json({ success: false, message: 'Duration and slot interval are invalid.' });
  }

  const availability = await ProviderAvailability.findOneAndUpdate(
    { providerId: provider._id },
    {
      $set: {
        schedule: normalized,
        durationMinutes: duration,
        slotIntervalMinutes: interval,
        temporarilyDisabled: temporarilyDisabled === true,
      },
    },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true }
  );
  res.status(200).json({ success: true, message: 'Availability updated.', availability });
});

export const blockProviderSlot = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ userId: req.user.id });
  if (!provider) return res.status(404).json({ success: false, message: 'Provider profile not found.' });
  const { date, timeSlot = '', reason = '' } = req.body || {};
  const parsedDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00.000Z`)
    : null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') ||
      !parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date ||
      (timeSlot && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timeSlot))) {
    return res.status(400).json({ success: false, message: 'Enter a valid date and optional time slot.' });
  }
  try {
    const blocked = await ProviderBlockedSlot.findOneAndUpdate(
      { providerId: provider._id, date: parsedDate, timeSlot },
      { $set: { reason: typeof reason === 'string' ? reason : '' } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    res.status(200).json({ success: true, blocked });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'That slot is already blocked.' });
    throw error;
  }
});

export const getAvailableSlots = asyncHandler(async (req, res) => {
  const { serviceId, date, city = '', area = '', pincode = '' } = req.query;
  if (!mongoose.isValidObjectId(serviceId) || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
    return res.status(400).json({ success: false, message: 'A valid service and date are required.' });
  }
  const bookingDate = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(bookingDate.getTime()) || bookingDate.toISOString().slice(0, 10) !== date) {
    return res.status(400).json({ success: false, message: 'Enter a valid service date.' });
  }
  const service = await Service.findOne(publicServiceFilter({ _id: serviceId }));
  if (!service) return res.status(404).json({ success: false, message: 'Active service listing was not found.' });
  if (await ServiceCategory.exists({ name: service.category, isActive: false })) {
    return res.status(404).json({ success: false, message: 'This service category is currently unavailable.' });
  }

  const location = { city: String(city), area: String(area), pincode: String(pincode) };
  const eligibleProviders = await findEligibleProviders(service.category, location);
  const weekday = kolkataWeekday(date);
  const slots = new Set();

  for (const provider of eligibleProviders) {
    const availability = await ProviderAvailability.findOne({ providerId: provider._id }).lean();
    if (!availability || availability.temporarilyDisabled) continue;
    const durationMinutes = Math.max(service.durationMinutes || 60, availability.durationMinutes || 60);
    const day = availability.schedule?.[weekday];
    if (!day?.available) continue;
    const start = timeToMinutes(day.start);
    const end = timeToMinutes(day.end);
    if (start === null || end === null) continue;

    const blockedFullDay = await ProviderBlockedSlot.exists({ providerId: provider._id, date: bookingDate, timeSlot: '' });
    if (blockedFullDay) continue;
    const blockedSlots = await ProviderBlockedSlot.find({ providerId: provider._id, date: bookingDate }).select('timeSlot').lean();
    const blockedSet = new Set(blockedSlots.map((blocked) => blocked.timeSlot).filter(Boolean));

    for (let cursor = start; cursor + durationMinutes <= end; cursor += availability.slotIntervalMinutes) {
      const timeSlot = minutesToTime(cursor);
      const overlapsBreak = (day.breaks || []).some((breakItem) => {
        const breakStart = timeToMinutes(breakItem.start);
        const breakEnd = timeToMinutes(breakItem.end);
        return cursor < breakEnd && cursor + durationMinutes > breakStart;
      });
      if (overlapsBreak || blockedSet.has(timeSlot)) continue;

      const [legacyBooking, locked] = await Promise.all([
        Booking.exists({
          providerId: provider._id,
          date: bookingDate,
          timeSlot,
          $or: [
            { slotReserved: true },
            { slotReserved: { $exists: false }, status: { $in: ['Accepted', 'Confirmed', 'Provider Assigned', 'On The Way', 'Service Started'] } },
          ],
        }),
        ProviderSlotLock.exists({
          providerId: provider._id,
          date: bookingDate,
          bucketMinute: { $in: reservationBuckets(cursor, durationMinutes) },
        }),
      ]);
      if (!legacyBooking && !locked) slots.add(timeSlot);
    }
  }

  res.status(200).json({
    success: true,
    date,
    timezone: 'Asia/Kolkata',
    slots: [...slots].sort(),
  });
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
    ? await Service.find(publicServiceFilter({
      _id: { $in: publishedServiceIds },
    })).select('category description experience serviceLocation address availableTime providerName phone createdBy').lean()
    : [];
  const publishedServiceById = new Map(publishedServices.map((service) => [service._id.toString(), service]));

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
