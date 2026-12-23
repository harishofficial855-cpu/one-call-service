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

  const service = await Service.findOne({ _id: serviceId, isActive: true });
  if (!service) {
    return res.status(404).json({ success: false, message: 'Active service listing was not found.' });
  }
  if (!Number.isFinite(Number(service.basePrice)) || Number(service.basePrice) <= 0) {
    return res.status(409).json({ success: false, message: 'This work does not have a valid fixed price yet.' });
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
  const busyProviderIds = await Booking.distinct('providerId', {
    providerId: { $in: eligibleProviders.map((provider) => provider._id) },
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
  const availableProviders = eligibleProviders.filter((provider) => !busyProviderSet.has(String(provider._id)));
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
    discount: 0,
    finalAmount: service.basePrice,
    instructions: instructions.trim(),
    paymentMethod,
    status: 'Pending',
  });

  try {
    await booking.save();
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'This booking slot is already active. Choose a different time.' });
    }
    throw error;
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

  await booking.save();

  const notificationType = status === 'Completed'
    ? 'Service Completed'
    : status === 'Cancelled'
      ? 'Booking Cancelled'
      : status === 'On The Way'
        ? 'Provider On The Way'
        : status === 'Service Started'
          ? 'Service Started'
          : status === 'Provider Assigned'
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
  if (!['Pending', 'Confirmed', 'Provider Assigned'].includes(booking.status)) {
    return res.status(409).json({ success: false, message: 'This booking can no longer be cancelled.' });
  }

  const reason = typeof cancelReason === 'string' ? cancelReason.trim() : '';
  if (reason.length > 500) return res.status(400).json({ success: false, message: 'Cancellation reason cannot exceed 500 characters.' });
  const cancelledBooking = await Booking.findOneAndUpdate(
    { _id: id, customerId: req.user.role === 'admin' ? booking.customerId : req.user.id, status: booking.status },
    { $set: { status: 'Cancelled', cancelReason: reason, activeSlot: false, slotReserved: false } },
    { returnDocument: 'after', runValidators: true }
  );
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
