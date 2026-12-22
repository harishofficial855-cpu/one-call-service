import Booking from '../models/Booking.js';
import Notification from '../models/Notification.js';
import Provider from '../models/Provider.js';
import Payment from '../models/Payment.js';
import Commission from '../models/Commission.js';
import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import { emitToUser } from './realtime.js';
import { splitEasySplitOrder } from './cashfree.js';

const ACTIVE_APPOINTMENT_STATUSES = ['Accepted', 'Confirmed', 'Provider Assigned', 'On The Way'];
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

const appointmentInstant = (booking) => {
  const date = booking.date.toISOString().slice(0, 10);
  return new Date(`${date}T${booking.timeSlot}:00+05:30`);
};

const publishNotifications = (notifications) => {
  for (const notification of notifications) {
    emitToUser(notification.userId, 'notification:new', {
      _id: notification._id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      bookingId: notification.bookingId,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    });
  }
};

const expirePendingRequests = async (now) => {
  const configuredMinutes = Number(process.env.BOOKING_REQUEST_EXPIRY_MINUTES || 30);
  if (!Number.isInteger(configuredMinutes) || configuredMinutes < 1 || configuredMinutes > 1440) {
    throw new Error('BOOKING_REQUEST_EXPIRY_MINUTES must be a whole number from 1 to 1440.');
  }
  const expiryTime = new Date(now.getTime() - configuredMinutes * MINUTE_MS);
  const candidates = await Booking.find({
    status: 'Pending',
    createdAt: { $lte: expiryTime },
  }).select('_id customerId eligibleProviderIds bookingId').limit(100).lean();

  for (const candidate of candidates) {
    const session = await mongoose.startSession();
    let notifications = [];
    try {
      await session.withTransaction(async () => {
        const expired = await Booking.findOneAndUpdate(
          { _id: candidate._id, status: 'Pending' },
          { $set: { status: 'Rejected', activeSlot: false, slotReserved: false } },
          { returnDocument: 'after', session }
        );
        if (!expired) return;
        const providers = await Provider.find({ _id: { $in: expired.eligibleProviderIds } })
          .select('userId').session(session).lean();
        const entries = [{
          userId: expired.customerId,
          type: 'Booking Expired',
          title: 'Booking request expired',
          message: `Your request ${expired.bookingId} expired because no provider accepted it in time.`,
          bookingId: expired._id,
        }, ...providers.map(({ userId }) => ({
          userId,
          type: 'Booking Expired',
          title: 'Booking request expired',
          message: `Request ${expired.bookingId} expired and is no longer available.`,
          bookingId: expired._id,
        }))];
        notifications = await Notification.insertMany(entries, { session });
      });
    } finally {
      await session.endSession();
    }
    publishNotifications(notifications);
  }
};

const sendReminder = async (booking, marker, label) => {
  const session = await mongoose.startSession();
  let notifications = [];
  try {
    await session.withTransaction(async () => {
      const current = await Booking.findOneAndUpdate(
        {
          _id: booking._id,
          status: { $in: ACTIVE_APPOINTMENT_STATUSES },
          [marker]: { $exists: false },
        },
        { $set: { [marker]: new Date() } },
        { returnDocument: 'after', session }
      );
      if (!current) return;
      const provider = current.providerId
        ? await Provider.findById(current.providerId).select('userId').session(session).lean()
        : null;
      const recipients = [
        {
          userId: current.customerId,
          type: 'Booking Reminder',
          title: 'Upcoming service reminder',
          message: `Your ${current.serviceName} service is scheduled in ${label} (${current.timeSlot} IST).`,
          bookingId: current._id,
        },
      ];
      if (provider) {
        recipients.push({
          userId: provider.userId,
          type: 'Booking Reminder',
          title: 'Upcoming service reminder',
          message: `Booking ${current.bookingId} is scheduled in ${label} (${current.timeSlot} IST).`,
          bookingId: current._id,
        });
      }
      notifications = await Notification.insertMany(recipients, { session });
    });
  } finally {
    await session.endSession();
  }
  publishNotifications(notifications);
};

const sendUpcomingReminders = async (now) => {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const bookings = await Booking.find({
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
    date: { $gte: new Date(today - 24 * HOUR_MS), $lte: new Date(today + 3 * 24 * HOUR_MS) },
  }).select('_id customerId providerId bookingId serviceName date timeSlot reminder24hSentAt reminder2hSentAt').limit(500).lean();

  for (const booking of bookings) {
    const appointment = appointmentInstant(booking);
    const timeUntil = appointment.getTime() - now.getTime();
    if (timeUntil <= 0) continue;
    if (!booking.reminder24hSentAt && timeUntil <= 24 * HOUR_MS && timeUntil > 2 * HOUR_MS) {
      await sendReminder(booking, 'reminder24hSentAt', '24 hours');
    }
    if (!booking.reminder2hSentAt && timeUntil <= 2 * HOUR_MS) {
      await sendReminder(booking, 'reminder2hSentAt', '2 hours');
    }
  }
};

const processDueEasySplits = async (now) => {
  if (process.env.CASHFREE_EASY_SPLIT_ENABLED !== 'true') return;
  const candidates = await Payment.find({
    status: 'Paid',
    easySplitStatus: { $in: ['Pending', 'Failed', 'Processing'] },
    easySplitNextAttemptAt: { $lte: now },
  }).select('+easySplitIdempotencyKey').limit(25).lean();

  for (const candidate of candidates) {
    const idempotencyKey = candidate.easySplitIdempotencyKey || randomUUID();
    const claimed = await Payment.findOneAndUpdate(
      {
        _id: candidate._id,
        status: 'Paid',
        easySplitStatus: { $in: ['Pending', 'Failed', 'Processing'] },
        easySplitNextAttemptAt: { $lte: now },
      },
      {
        $set: {
          easySplitStatus: 'Processing',
          easySplitIdempotencyKey: idempotencyKey,
          easySplitNextAttemptAt: new Date(now.getTime() + 5 * MINUTE_MS),
        },
        $inc: { easySplitAttemptCount: 1 },
      },
      { returnDocument: 'after' }
    ).select('+easySplitIdempotencyKey');
    if (!claimed) continue;

    try {
      const booking = await Booking.findById(claimed.bookingId).select('providerId commissionRate');
      const provider = booking?.providerId
        ? await Provider.findOne({
          _id: booking.providerId,
          isActive: true,
          isVerified: true,
          cashfreeVendorStatus: 'Active',
        }).select('cashfreeVendorId')
        : null;
      if (!booking || !provider?.cashfreeVendorId) {
        throw new Error('Assigned provider is not active for Easy Split.');
      }

      await splitEasySplitOrder({
        orderId: claimed.cashfreeOrderId,
        vendorId: provider.cashfreeVendorId,
        vendorPercentage: 100 - Number(booking.commissionRate ?? 10),
        idempotencyKey,
      });
      await Payment.updateOne(
        { _id: claimed._id, easySplitStatus: 'Processing' },
        { $set: { easySplitStatus: 'Split', easySplitLastError: '' }, $unset: { easySplitNextAttemptAt: 1 } }
      );
      await Commission.updateOne(
        { bookingId: booking._id, settlementStatus: { $ne: 'Settled' } },
        { $set: { settlementStatus: 'Split' } }
      );
    } catch (error) {
      const delayMinutes = Math.min(60, 2 ** Math.min(claimed.easySplitAttemptCount, 6));
      await Payment.updateOne(
        { _id: claimed._id, easySplitStatus: 'Processing' },
        {
          $set: {
            easySplitStatus: 'Failed',
            easySplitLastError: 'Easy Split request failed. It will be retried.',
            easySplitNextAttemptAt: new Date(now.getTime() + delayMinutes * MINUTE_MS),
          },
        }
      );
      console.error(`Cashfree Easy Split failed for payment ${claimed._id}:`, error?.name || 'UnknownError');
    }
  }
};

export const runBookingJobs = async (now = new Date()) => {
  await expirePendingRequests(now);
  await sendUpcomingReminders(now);
  await processDueEasySplits(now);
};

export const startBookingJobs = () => {
  const run = () => runBookingJobs().catch((error) => {
    console.error('Booking expiry/reminder worker failed:', error);
  });
  const timer = setInterval(run, 60 * 1000);
  timer.unref();
  run();
  return () => clearInterval(timer);
};
