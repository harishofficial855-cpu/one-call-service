import mongoose from 'mongoose';
import Booking from '../models/Booking.js';
import Service from '../models/Service.js';
import Provider from '../models/Provider.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { findEligibleProviders } from '../services/bookingEligibility.js';
import { createNotifications } from '../services/notifications.js';
import { emitToUser } from '../services/realtime.js';
import ProviderAvailability from '../models/ProviderAvailability.js';
import ProviderBlockedSlot from '../models/ProviderBlockedSlot.js';
import ProviderSlotLock from '../models/ProviderSlotLock.js';
import ServiceCategory from '../models/ServiceCategory.js';
import Commission from '../models/Commission.js';
import Payment from '../models/Payment.js';
import Subscription from '../models/Subscription.js';
import { publicServiceFilter } from '../services/serviceVisibility.js';

const dateInKolkata = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return { date: `${values.year}-${values.month}-${values.day}`, time: `${values.hour}:${values.minute}` };
};

const timeToMinutes = (value) => {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};

const kolkataWeekday = (dateValue) => new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Kolkata',
  weekday: 'long',
}).format(new Date(`${dateValue}T12:00:00+05:30`)).toLowerCase();

const reservationBuckets = (startMinute, durationMinutes) => {
  const firstBucket = Math.floor(startMinute / 5) * 5;
  const finalBucket = Math.ceil((startMinute + durationMinutes) / 5) * 5;
  const buckets = [];
  for (let minute = firstBucket; minute < finalBucket; minute += 5) buckets.push(minute);
  return buckets;
};

export const createBooking = asyncHandler(async (req, res) => {
  const {
    serviceId,
    date,
    timeSlot,
    location,
    customerDetails,
    instructions = '',
    paymentMethod = 'Cash on Service',
  } = req.body || {};
  const dateValue = typeof date === 'string' ? date : '';
  const timeValue = typeof timeSlot === 'string' ? timeSlot : '';
  if (
    !mongoose.isValidObjectId(serviceId) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dateValue) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(timeValue) ||
    !location || typeof location !== 'object' ||
    !customerDetails || typeof customerDetails !== 'object'
  ) {
    return res.status(400).json({ success: false, message: 'Choose a valid service, date, time, address, and contact details.' });
  }

  const bookingDate = new Date(`${dateValue}T00:00:00.000Z`);
  if (Number.isNaN(bookingDate.getTime()) || bookingDate.toISOString().slice(0, 10) !== dateValue) {
    return res.status(400).json({ success: false, message: 'Enter a valid booking date.' });
  }
  const currentKolkata = dateInKolkata();
  if (dateValue < currentKolkata.date || (dateValue === currentKolkata.date && timeValue <= currentKolkata.time)) {
    return res.status(400).json({ success: false, message: 'Choose a future date and time in India Standard Time.' });
  }

  const address = {};
  for (const field of ['street', 'area', 'city', 'pincode', 'landmark']) {
    const value = location[field] === undefined ? '' : location[field];
    if (typeof value !== 'string' || value.length > (field === 'landmark' ? 200 : 160)) {
      return res.status(400).json({ success: false, message: 'Service address contains invalid or overly long fields.' });
    }
    address[field] = value.trim();
  }
  if (!address.street || !address.area || !address.city || !/^[0-9]{4,10}$/.test(address.pincode)) {
    return res.status(400).json({ success: false, message: 'Street, area, city, and a valid postal code are required.' });
  }

  const fullName = typeof customerDetails.fullName === 'string' ? customerDetails.fullName.trim() : '';
  const phone = typeof customerDetails.phone === 'string' ? customerDetails.phone.trim() : '';
  const email = typeof customerDetails.email === 'string' ? customerDetails.email.trim().toLowerCase() : '';
  if (
    !fullName || fullName.length > 160 ||
    !/^[+()\d\s-]{7,30}$/.test(phone) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return res.status(400).json({ success: false, message: 'Enter valid customer contact details.' });
  }
  if (typeof instructions !== 'string' || instructions.length > 2000) {
    return res.status(400).json({ success: false, message: 'Instructions cannot exceed 2,000 characters.' });
  }
  if (paymentMethod !== 'Cash on Service') {
    return res.status(503).json({ success: false, message: 'Online service payments are not configured. Choose cash on service.' });
  }

  const service = await Service.findOne(publicServiceFilter({ _id: serviceId }));
  if (!service) {
    return res.status(404).json({ success: false, message: 'Active service listing was not found.' });
  }
  if (!Number.isFinite(Number(service.basePrice)) || Number(service.basePrice) <= 0) {
    return res.status(409).json({ success: false, message: 'This work does not have a valid fixed price yet.' });
  }
  if (await ServiceCategory.exists({ name: service.category, isActive: false })) {
    return res.status(404).json({ success: false, message: 'This service category is currently unavailable.' });
  }

  let eligibleProviders = await findEligibleProviders(service.category, address);
  let assignedProviderUserId = service.createdBy;
  if (!assignedProviderUserId) {
    const verifications = await ProviderServiceVerification.find({
      selectedServiceIds: service._id,
      status: 'approved',
      publicationStatus: 'published',
    }).select('providerUserId').lean();
    const assignedProviderIds = [...new Set(verifications.map((verification) => String(verification.providerUserId)))];
    if (assignedProviderIds.length > 1) {
      return res.status(409).json({ success: false, message: 'This work is linked to multiple providers and cannot be booked until its assignment is resolved.' });
    }
    assignedProviderUserId = assignedProviderIds[0] || null;
  }
  if (assignedProviderUserId) {
    const approvedProviderAccount = await User.exists({
      _id: assignedProviderUserId,
      role: 'provider',
      isActive: true,
      approvalStatus: 'Approved',
    });
    if (!approvedProviderAccount) {
      return res.status(409).json({ success: false, message: 'This provider is not currently available for bookings.' });
    }
    eligibleProviders = eligibleProviders.filter(
      (provider) => String(provider.userId) === String(assignedProviderUserId)
    );
    if (!eligibleProviders.length) {
      return res.status(409).json({ success: false, message: 'This provider is not approved for this service or does not cover the requested location.' });
    }
  }
  if (!eligibleProviders.length) {
    return res.status(409).json({ success: false, message: 'No approved provider currently covers this service and location.' });
  }
  const commissionRate = Number(service.commissionPercent ?? process.env.PLATFORM_COMMISSION_PERCENT ?? 10);
  if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
    return res.status(503).json({ success: false, message: 'Service commission is not configured correctly.' });
  }
  const weekday = kolkataWeekday(dateValue);
  const availableProvidersForSlot = [];
  const durationByProviderId = new Map();
  for (const provider of eligibleProviders) {
    const availability = await ProviderAvailability.findOne({ providerId: provider._id }).lean();
    if (!availability || availability.temporarilyDisabled) continue;
    const day = availability.schedule?.[weekday];
    const start = timeToMinutes(day?.start);
    const end = timeToMinutes(day?.end);
    const selected = timeToMinutes(timeValue);
    const durationMinutes = Math.max(service.durationMinutes || 60, availability.durationMinutes || 60);
    if (!day?.available || start === null || end === null || selected === null ||
        selected < start || selected + durationMinutes > end) continue;
    if ((day.breaks || []).some((breakItem) => {
      const breakStart = timeToMinutes(breakItem.start);
      const breakEnd = timeToMinutes(breakItem.end);
      return breakStart !== null && breakEnd !== null &&
        selected < breakEnd && selected + durationMinutes > breakStart;
    })) continue;
    const blocked = await ProviderBlockedSlot.exists({
      providerId: provider._id,
      date: bookingDate,
      $or: [{ timeSlot: '' }, { timeSlot: timeValue }],
    });
    if (!blocked) {
      availableProvidersForSlot.push(provider);
      durationByProviderId.set(String(provider._id), durationMinutes);
    }
  }
  if (!availableProvidersForSlot.length) {
    return res.status(409).json({ success: false, message: 'That time slot is not available. Choose another slot.' });
  }

  const busyProviderIds = await Booking.distinct('providerId', {
    providerId: { $in: availableProvidersForSlot.map((provider) => provider._id) },
    date: bookingDate,
    timeSlot: timeValue,
    $or: [
      { slotReserved: true },
      {
        slotReserved: { $exists: false },
        status: { $in: ['Confirmed', 'Provider Assigned', 'On The Way', 'Service Started'] },
      },
    ],
  });
  const busyProviderSet = new Set(busyProviderIds.map(String));
  const availableProviders = [];
  for (const provider of availableProvidersForSlot) {
    if (busyProviderSet.has(String(provider._id))) continue;
    const locked = await ProviderSlotLock.exists({
      providerId: provider._id,
      date: bookingDate,
      bucketMinute: { $in: reservationBuckets(timeToMinutes(timeValue), durationByProviderId.get(String(provider._id))) },
    });
    if (!locked) availableProviders.push(provider);
  }
  if (!availableProviders.length) {
    return res.status(409).json({ success: false, message: 'No approved provider is available for that date and time. Choose another slot.' });
  }
  const slotAlreadyRequested = await Booking.exists({
    customerId: req.user.id,
    serviceId,
    date: bookingDate,
    timeSlot: timeValue,
    $or: [
      { activeSlot: true },
      {
        activeSlot: { $exists: false },
        status: { $nin: ['Completed', 'Cancelled'] },
      },
    ],
  });
  if (slotAlreadyRequested) {
    return res.status(409).json({ success: false, message: 'You already have an active request for this service and time.' });
  }

  const membershipNow = new Date();
  const membership = await Subscription.findOne({
    userId: req.user.id,
    status: 'Active',
    paymentStatus: 'Paid',
    isActive: true,
    startDate: { $lte: membershipNow },
    endDate: { $gt: membershipNow },
    discountPercent: { $gt: 0 },
    $or: [
      { maxDiscountUses: 0 },
      { $expr: { $lt: ['$discountUsesUsed', '$maxDiscountUses'] } },
    ],
  }).sort({ discountPercent: -1, maxDiscount: -1 });
  let membershipDiscount = 0;
  if (membership) {
    membershipDiscount = Math.round(
      Math.min(
        service.basePrice,
        membership.maxDiscount == null
          ? service.basePrice * membership.discountPercent / 100
          : Math.min(service.basePrice * membership.discountPercent / 100, membership.maxDiscount)
      ) * 100
    ) / 100;
  }

  const booking = new Booking({
    customerId: req.user.id,
    serviceId,
    serviceName: service.name,
    category: service.category,
    date: bookingDate,
    timeSlot: timeValue,
    location: address,
    eligibleProviderIds: availableProviders.map((provider) => provider._id),
    customerDetails: {
      fullName,
      phone,
      email,
    },
    serviceAmount: service.basePrice,
    inspectionCharge: service.inspectionCharge || 0,
    discount: membershipDiscount,
    membershipSubscriptionId: membershipDiscount > 0 ? membership._id : null,
    finalAmount: Math.max(0, service.basePrice - membershipDiscount),
    commissionRate,
    instructions: instructions.trim(),
    paymentMethod,
    status: 'Pending',
  });

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (membershipDiscount > 0) {
        const membershipFilter = {
          _id: membership._id,
          status: 'Active',
          paymentStatus: 'Paid',
          isActive: true,
          startDate: { $lte: membershipNow },
          endDate: { $gt: membershipNow },
        };
        if (membership.maxDiscountUses > 0) {
          membershipFilter.discountUsesUsed = { $lt: membership.maxDiscountUses };
        }
        const claimedMembership = await Subscription.findOneAndUpdate(
          membershipFilter,
          { $inc: { discountUsesUsed: 1 } },
          { returnDocument: 'after', session }
        );
        if (!claimedMembership) {
          booking.discount = 0;
          booking.membershipSubscriptionId = null;
          booking.finalAmount = service.basePrice;
        }
      }
      await booking.save({ session });
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'This booking slot is already active. Choose a different time.' });
    }
    throw error;
  } finally {
    await session.endSession();
  }

  const providerUsers = await Provider.find({ _id: { $in: booking.eligibleProviderIds } }).select('userId');
  await createNotifications([
    {
      userId: req.user.id,
      type: 'Booking Created',
      title: 'Booking request submitted',
      message: `Your request for ${service.name} is waiting for an approved provider.`,
      bookingId: booking._id,
    },
    ...providerUsers.map(({ userId }) => ({
      userId,
      type: 'Booking Created',
      title: 'New service request',
      message: `${service.name} requested in ${address.area}, ${address.city}.`,
      bookingId: booking._id,
    })),
  ]);
  providerUsers.forEach(({ userId }) => emitToUser(userId, 'booking:request', {
    _id: booking._id,
    bookingId: booking.bookingId,
    serviceName: booking.serviceName,
    category: booking.category,
    date: booking.date,
    timeSlot: booking.timeSlot,
    location: { area: address.area, city: address.city },
    customerName: fullName,
  }));

  return res.status(201).json({
    success: true,
    message: 'Booking created successfully',
    booking,
    bookingId: booking.bookingId,
  });
});

export const submitInspectionQuotation = asyncHandler(async (req, res) => {
  const { bookingId } = req.params;
  const { amount, note = '' } = req.body || {};
  const quoteAmount = Number(amount);
  if (!mongoose.isValidObjectId(bookingId) ||
      !Number.isFinite(quoteAmount) || quoteAmount <= 0 || quoteAmount > 10000000 ||
      typeof note !== 'string' || note.trim().length > 2000) {
    return res.status(400).json({ success: false, message: 'Enter a valid quotation amount and note.' });
  }
  const provider = await Provider.findOne({ userId: req.user.id, isActive: true, isVerified: true }).select('_id userId');
  if (!provider) return res.status(404).json({ success: false, message: 'Approved provider profile not found.' });
  const booking = await Booking.findById(bookingId).select('serviceId serviceName customerId providerId status paymentStatus');
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
  if (String(booking.providerId) !== String(provider._id) ||
      !['Accepted', 'Confirmed', 'Provider Assigned', 'On The Way', 'Service Started'].includes(booking.status)) {
    return res.status(403).json({ success: false, message: 'Only the assigned provider can quote this active booking.' });
  }
  if (booking.paymentStatus === 'Paid') {
    return res.status(409).json({ success: false, message: 'A new quotation cannot be submitted after payment.' });
  }
  if (await Payment.exists({ bookingId: booking._id, paymentMethod: 'Online Payment' })) {
    return res.status(409).json({ success: false, message: 'A quotation cannot change after online checkout has started.' });
  }
  const service = await Service.findById(booking.serviceId).select('priceType');
  if (service?.priceType !== 'Inspection') {
    return res.status(409).json({ success: false, message: 'This service does not use inspection-based quotations.' });
  }

  const updated = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      providerId: provider._id,
      paymentStatus: { $ne: 'Paid' },
      status: { $in: ['Accepted', 'Confirmed', 'Provider Assigned', 'On The Way', 'Service Started'] },
      quotationHistory: { $not: { $elemMatch: { status: 'Pending' } } },
    },
    {
      $push: {
        quotationHistory: {
          amount: Math.round(quoteAmount * 100) / 100,
          note: note.trim(),
          submittedBy: provider._id,
          status: 'Pending',
        },
      },
    },
    { returnDocument: 'after', runValidators: true }
  );
  if (!updated) return res.status(409).json({ success: false, message: 'Booking changed or already has a pending quotation.' });

  await createNotifications([{
    userId: updated.customerId,
    type: 'Inspection Quotation',
    title: 'Provider sent a final quotation',
    message: `Review the quotation for booking ${updated.bookingId} and accept or reject it.`,
    bookingId: updated._id,
  }]);
  return res.status(200).json({ success: true, booking: updated });
});

export const respondToInspectionQuotation = asyncHandler(async (req, res) => {
  const { bookingId, quotationId } = req.params;
  const { decision } = req.body || {};
  if (!mongoose.isValidObjectId(bookingId) || !mongoose.isValidObjectId(quotationId) ||
      !['Accepted', 'Rejected'].includes(decision)) {
    return res.status(400).json({ success: false, message: 'Choose a valid quotation and accept or reject it.' });
  }
  const booking = await Booking.findOne({
    _id: bookingId,
    customerId: req.user.id,
    paymentStatus: { $ne: 'Paid' },
    quotationHistory: { $elemMatch: { _id: quotationId, status: 'Pending' } },
  }).select('quotationHistory providerId bookingId status');
  if (!booking) return res.status(404).json({ success: false, message: 'Pending quotation not found for this customer.' });
  if (await Payment.exists({ bookingId: booking._id, paymentMethod: 'Online Payment' })) {
    return res.status(409).json({ success: false, message: 'The quotation cannot be changed after online checkout has started.' });
  }
  const quote = booking.quotationHistory.id(quotationId);
  if (!quote) return res.status(404).json({ success: false, message: 'Quotation not found.' });

  const update = {
    'quotationHistory.$[quotation].status': decision,
    'quotationHistory.$[quotation].respondedAt': new Date(),
  };
  if (decision === 'Accepted') {
    update.approvedQuotationAmount = quote.amount;
    update.finalAmount = quote.amount;
  }
  const updated = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      customerId: req.user.id,
      paymentStatus: { $ne: 'Paid' },
      'quotationHistory._id': quotationId,
      'quotationHistory.status': 'Pending',
    },
    { $set: update },
    {
      arrayFilters: [{ 'quotation._id': quotationId, 'quotation.status': 'Pending' }],
      returnDocument: 'after',
      runValidators: true,
    }
  );
  if (!updated) return res.status(409).json({ success: false, message: 'Quotation was already answered or payment has started.' });

  const provider = await Provider.findById(updated.providerId).select('userId');
  if (provider) {
    await createNotifications([{
      userId: provider.userId,
      type: 'Inspection Quotation',
      title: `Customer ${decision.toLowerCase()} your quotation`,
      message: `The customer ${decision.toLowerCase()} the quotation for booking ${updated.bookingId}.`,
      bookingId: updated._id,
    }]);
  }
  return res.status(200).json({ success: true, booking: updated });
});

export const getBookingById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const booking = await Booking.findById(id)
    .populate('serviceId', 'name category basePrice')
    .populate({ path: 'providerId', populate: { path: 'userId', select: 'name phone' } });

  if (!booking) {
    return res.status(404).json({
      success: false,
      message: 'Booking not found',
    });
  }

  // Check authorization
  if (booking.customerId.toString() !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Unauthorized',
    });
  }

  res.status(200).json({
    success: true,
    booking,
  });
});

export const getMyBookings = asyncHandler(async (req, res) => {
  const { status } = req.query;

  let filter = { customerId: req.user.id };

  if (status) {
    filter.status = status;
  }

  const bookings = await Booking.find(filter)
    .populate('serviceId', 'name category basePrice')
    .populate({ path: 'providerId', populate: { path: 'userId', select: 'name phone' } })
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: bookings.length,
    bookings,
  });
});

export const updateBookingStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ success: false, message: 'Booking ID is invalid.' });
  }

  const validStatuses = [
    'Pending',
    'Accepted',
    'Confirmed',
    'Provider Assigned',
    'On The Way',
    'Service Started',
    'Completed',
    'Cancelled',
  ];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid status',
    });
  }

  const booking = await Booking.findById(id);

  if (!booking) {
    return res.status(404).json({
      success: false,
      message: 'Booking not found',
    });
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      booking.status = status;
      if (status === 'Completed') {
        booking.completedAt = Date.now();
        booking.activeSlot = false;
        booking.slotReserved = false;
      }
      if (status === 'Cancelled') {
        booking.activeSlot = false;
        booking.slotReserved = false;
      }
      await booking.save({ session });
      if (status === 'Completed' || status === 'Cancelled') {
        await ProviderSlotLock.deleteMany({ bookingId: booking._id }, { session });
      }
      if (status === 'Completed' && booking.providerId) {
        const commissionRate = Number(booking.commissionRate ?? process.env.PLATFORM_COMMISSION_PERCENT ?? 10);
        if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
          throw new Error('PLATFORM_COMMISSION_PERCENT must be a number from 0 to 100.');
        }
        const bookingAmount = Number(booking.finalAmount || booking.serviceAmount || 0);
        const platformCommission = Math.round((bookingAmount * commissionRate / 100) * 100) / 100;
        await Commission.findOneAndUpdate(
          { bookingId: booking._id },
          {
            $setOnInsert: {
              bookingId: booking._id,
              providerId: booking.providerId,
              customerId: booking.customerId,
              bookingAmount,
              commissionRate,
              platformCommission,
              providerEarnings: Math.round((bookingAmount - platformCommission) * 100) / 100,
              paymentStatus: booking.paymentStatus === 'Paid' ? 'Paid' : 'Pending',
            },
          },
          { upsert: true, setDefaultsOnInsert: true, session }
        );
      }
    });
  } finally {
    await session.endSession();
  }

  const notificationType = status === 'Completed'
    ? 'Service Completed'
    : status === 'Cancelled'
      ? 'Booking Cancelled'
      : status === 'On The Way'
        ? 'Provider On The Way'
        : status === 'Service Started'
          ? 'Service Started'
          : ['Accepted', 'Provider Assigned'].includes(status)
            ? 'Booking Confirmed'
            : 'Booking Created';
  await createNotifications([{
    userId: booking.customerId,
    type: notificationType,
    title: 'Booking status updated',
    message: `Your booking status has been updated to ${status}.`,
    bookingId: booking._id,
  }]);

  res.status(200).json({
    success: true,
    message: 'Booking status updated successfully',
    booking,
  });
});

export const cancelBooking = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { cancelReason } = req.body || {};

  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ success: false, message: 'Booking ID is invalid.' });
  }
  const booking = await Booking.findById(id);

  if (!booking) {
    return res.status(404).json({
      success: false,
      message: 'Booking not found',
    });
  }
  if (req.user.role !== 'admin' && booking.customerId.toString() !== req.user.id) {
    return res.status(403).json({ success: false, message: 'You can only cancel your own booking.' });
  }

  if (booking.status === 'Cancelled') {
    return res.status(400).json({
      success: false,
      message: 'Booking is already cancelled',
    });
  }

  if (booking.status === 'Completed') {
    return res.status(400).json({
      success: false,
      message: 'Cannot cancel a completed booking',
    });
  }
  if (!['Pending', 'Accepted', 'Confirmed', 'Provider Assigned'].includes(booking.status)) {
    return res.status(409).json({ success: false, message: 'This booking can no longer be cancelled.' });
  }

  const reason = typeof cancelReason === 'string' ? cancelReason.trim() : '';
  if (reason.length > 500) return res.status(400).json({ success: false, message: 'Cancellation reason cannot exceed 500 characters.' });
  let cancelledBooking;
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      cancelledBooking = await Booking.findOneAndUpdate(
        { _id: id, customerId: req.user.role === 'admin' ? booking.customerId : req.user.id, status: booking.status },
        { $set: { status: 'Cancelled', cancelReason: reason, activeSlot: false, slotReserved: false } },
        { returnDocument: 'after', runValidators: true, session }
      );
      if (cancelledBooking) await ProviderSlotLock.deleteMany({ bookingId: cancelledBooking._id }, { session });
    });
  } finally {
    await session.endSession();
  }
  if (!cancelledBooking) return res.status(409).json({ success: false, message: 'Booking status changed before cancellation.' });

  const notifications = [{
    userId: cancelledBooking.customerId,
    type: 'Booking Cancelled',
    title: 'Booking cancelled',
    message: 'Your booking has been cancelled.',
    bookingId: cancelledBooking._id,
  }];
  if (cancelledBooking.providerId) {
    const provider = await Provider.findById(cancelledBooking.providerId).select('userId');
    if (provider) notifications.push({
      userId: provider.userId,
      type: 'Booking Cancelled',
      title: 'Booking cancelled',
      message: `Booking ${cancelledBooking.bookingId} was cancelled.`,
      bookingId: cancelledBooking._id,
    });
  }
  await createNotifications(notifications);

  return res.status(200).json({
    success: true,
    message: 'Booking cancelled successfully',
    booking: cancelledBooking,
  });
});

export const getAllBookings = asyncHandler(async (req, res) => {
  const { status } = req.query;

  let filter = {};

  if (status) {
    filter.status = status;
  }

  const bookings = await Booking.find(filter)
    .populate('customerId', 'name phone email')
    .populate('providerId', 'name phone')
    .populate('serviceId', 'name category')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: bookings.length,
    bookings,
  });
});
