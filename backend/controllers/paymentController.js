import Payment from '../models/Payment.js';
import Booking from '../models/Booking.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import mongoose from 'mongoose';
import Commission from '../models/Commission.js';
import Provider from '../models/Provider.js';
import User from '../models/User.js';
import Subscription from '../models/Subscription.js';
import { notifyMembershipPaid } from './membershipController.js';
import { randomUUID } from 'node:crypto';
import {
  createCashfreeOrder,
  createCashfreeRefund,
  getCashfreeOrder,
  verifyCashfreeWebhookSignature,
} from '../services/cashfree.js';

const createOnlinePayment = async (booking, customerId) => {
  if (process.env.CASHFREE_EASY_SPLIT_ENABLED !== 'true') {
    return { status: 503, body: { success: false, message: 'Cashfree service payments are not enabled for this merchant.' } };
  }
  if (!booking.providerId || !['Accepted', 'Confirmed', 'Provider Assigned'].includes(booking.status)) {
    return { status: 409, body: { success: false, message: 'Online payment is available after a provider accepts the booking.' } };
  }
  const provider = await Provider.findOne({
    _id: booking.providerId,
    isActive: true,
    isVerified: true,
    cashfreeVendorStatus: 'Active',
  }).select('cashfreeVendorId');
  if (!provider?.cashfreeVendorId) {
    return { status: 409, body: { success: false, message: 'The assigned provider is not active for Cashfree settlements yet.' } };
  }
  if (booking.paymentStatus === 'Paid' || booking.status === 'Cancelled') {
    return { status: 409, body: { success: false, message: 'This booking cannot accept another payment.' } };
  }
  if (booking.quotationHistory?.some((quotation) => quotation.status === 'Pending')) {
    return { status: 409, body: { success: false, message: 'Accept or reject the provider quotation before paying.' } };
  }

  const orderId = `ocs-${booking.bookingId.toLowerCase()}`;
  let payment;
  try {
    payment = await Payment.findOneAndUpdate(
      { bookingId: booking._id, paymentMethod: 'Online Payment' },
      {
        $setOnInsert: {
          bookingId: booking._id,
          customerId,
          amount: booking.approvedQuotationAmount ?? booking.finalAmount,
          paymentMethod: 'Online Payment',
          status: 'Pending',
          cashfreeOrderId: orderId,
          cashfreeIdempotencyKey: randomUUID(),
          easySplitIdempotencyKey: randomUUID(),
          easySplitStatus: 'Pending',
          easySplitNextAttemptAt: null,
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true, runValidators: true }
    ).select('+cashfreeIdempotencyKey +paymentSessionId');
  } catch (error) {
    if (error.code !== 11000) throw error;
    payment = await Payment.findOne({ bookingId: booking._id, paymentMethod: 'Online Payment' })
      .select('+cashfreeIdempotencyKey +paymentSessionId');
  }
  if (!payment || String(payment.customerId) !== String(customerId)) {
    return { status: 409, body: { success: false, message: 'Payment is already associated with another request.' } };
  }
  if (payment.status === 'Paid' || payment.status === 'Refunded') {
    return { status: 409, body: { success: false, message: 'This booking has already been paid.' } };
  }
  if (!payment.cashfreeOrderId || !payment.cashfreeIdempotencyKey) {
    throw new Error('Online payment record is missing its Cashfree order metadata.');
  }

  if (!payment.paymentSessionId) {
    const user = await User.findById(customerId).select('email');
    const order = await createCashfreeOrder({
      orderId: payment.cashfreeOrderId,
      amount: payment.amount,
      customerId,
      customerName: booking.customerDetails.fullName,
      customerPhone: booking.customerDetails.phone,
      customerEmail: user?.email || booking.customerDetails.email,
      note: `Service booking ${booking.bookingId}`,
      tags: { booking_id: booking.bookingId },
      idempotencyKey: payment.cashfreeIdempotencyKey,
      returnUrl: process.env.CASHFREE_SERVICE_RETURN_URL,
    });
    payment.cashfreeCfOrderId = order.cfOrderId;
    payment.paymentSessionId = order.paymentSessionId;
    await payment.save();
  }

  return {
    status: 200,
    body: {
      success: true,
      paymentId: payment._id,
      paymentSessionId: payment.paymentSessionId,
      orderId: payment.cashfreeOrderId,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      cashfreeEnvironment: process.env.CASHFREE_ENVIRONMENT === 'production' ? 'production' : 'sandbox',
    },
  };
};

export const createPayment = asyncHandler(async (req, res) => {
  const { bookingId, paymentMethod = 'Cash on Service' } = req.body || {};
  if (!mongoose.isValidObjectId(bookingId)) {
    return res.status(400).json({ success: false, message: 'A valid booking ID is required.' });
  }
  if (!['Cash on Service', 'Online Payment'].includes(paymentMethod)) {
    return res.status(400).json({ success: false, message: 'Select a supported payment method.' });
  }
  if (paymentMethod === 'Online Payment' && process.env.CASHFREE_EASY_SPLIT_ENABLED !== 'true') {
    return res.status(503).json({
      success: false,
      message: 'Cashfree service payments are not enabled for this merchant.',
    });
  }
  if (!mongoose.isValidObjectId(req.user.id)) {
    return res.status(401).json({ success: false, message: 'A valid customer account is required.' });
  }
  const booking = await Booking.findOne({ _id: bookingId, customerId: req.user.id });
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found for this customer.' });
  }
  if (paymentMethod === 'Online Payment') {
    const result = await createOnlinePayment(booking, req.user.id);
    return res.status(result.status).json(result.body);
  }
  if (booking.status === 'Cancelled') {
    return res.status(409).json({ success: false, message: 'A cancelled booking cannot be paid.' });
  }
  if (booking.paymentStatus === 'Paid') {
    return res.status(409).json({ success: false, message: 'This booking has already been paid.' });
  }

  if (paymentMethod !== 'Cash on Service') {
    return res.status(503).json({
      success: false,
      message: 'This payment method is not configured. No payment has been recorded.',
    });
  }

  const payment = new Payment({
    bookingId,
    customerId: req.user.id,
    amount: booking.finalAmount,
    paymentMethod,
    status: 'Pending',
    paymentDate: null,
  });

  await payment.save();

  return res.status(201).json({
    success: true,
    message: 'Payment recorded successfully',
    payment,
  });
});

export const getPaymentById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const payment = await Payment.findById(id).populate('bookingId');

  if (!payment) {
    return res.status(404).json({
      success: false,
      message: 'Payment not found',
    });
  }
  if (payment.customerId.toString() !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'You are not authorized to view this payment.' });
  }

  res.status(200).json({
    success: true,
    payment,
  });
});

export const getMyPayments = asyncHandler(async (req, res) => {
  const payments = await Payment.find({ customerId: req.user.id })
    .populate('bookingId', 'bookingId serviceName date status')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: payments.length,
    payments,
  });
});

export const getAllPayments = asyncHandler(async (req, res) => {
  const { status } = req.query;

  let filter = {};

  if (status) {
    filter.status = status;
  }

  const payments = await Payment.find(filter)
    .populate('customerId', 'name email')
    .populate('bookingId', 'bookingId serviceName amount')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: payments.length,
    payments,
  });
});

export const cashfreeServicePaymentWebhook = asyncHandler(async (req, res) => {
  const rawBody = req.rawBody;
  const timestamp = req.get('x-webhook-timestamp');
  const signature = req.get('x-webhook-signature');
  const secret = process.env.CASHFREE_CLIENT_SECRET?.trim();
  if (!verifyCashfreeWebhookSignature(rawBody, timestamp, signature, secret)) {
    return res.status(401).json({ success: false, message: 'Invalid Cashfree webhook signature.' });
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid Cashfree webhook payload.' });
  }
  if (event.type !== 'PAYMENT_SUCCESS_WEBHOOK') {
    if (event.type === 'PAYMENT_FAILED_WEBHOOK') {
      const failedOrderId = event.data?.order?.order_id;
      const failedPayment = event.data?.payment;
      if (typeof failedOrderId !== 'string' || failedPayment?.payment_status !== 'FAILED') {
        return res.status(400).json({ success: false, message: 'Cashfree payment failure details are missing.' });
      }
      const order = await getCashfreeOrder(failedOrderId);
      if (order.order_currency !== 'INR') {
        return res.status(409).json({ success: false, message: 'Cashfree failure currency did not match INR.' });
      }
      const paymentRecord = await Payment.findOne({ cashfreeOrderId: failedOrderId });
      if (paymentRecord) {
        if (Number(order.order_amount) !== Number(paymentRecord.amount)) {
          return res.status(409).json({ success: false, message: 'Cashfree failure amount did not match the recorded payment.' });
        }
        const updated = await Payment.findOneAndUpdate(
          { _id: paymentRecord._id, status: { $in: ['Pending', 'Failed'] } },
          { $set: { status: 'Failed' } },
          { returnDocument: 'after' }
        );
        if (updated) {
          await Booking.updateOne(
            { _id: updated.bookingId, customerId: updated.customerId, paymentStatus: { $ne: 'Paid' } },
            { $set: { paymentStatus: 'Failed' } }
          );
          await createNotifications([{
            userId: updated.customerId,
            type: 'Payment Failed',
            title: 'Payment was not completed',
            message: `Payment for booking ${updated.bookingId} failed. You can try again.`,
            bookingId: updated.bookingId,
          }]);
        }
        return res.status(200).json({ success: true, duplicate: !updated });
      }
      const subscription = await Subscription.findOne({ cashfreeOrderId: failedOrderId });
      if (!subscription) return res.status(200).json({ success: true, ignored: true });
      if (Number(order.order_amount) !== Number(subscription.price)) {
        return res.status(409).json({ success: false, message: 'Cashfree failure amount did not match the membership price.' });
      }
      await Subscription.updateOne(
        { _id: subscription._id, status: 'Pending', paymentStatus: 'Pending' },
        { $set: { paymentStatus: 'Failed' } }
      );
      return res.status(200).json({ success: true });
    }

    if (event.type === 'REFUND_STATUS_WEBHOOK') {
      const refund = event.data?.refund;
      if (typeof refund?.refund_id !== 'string' || !['SUCCESS', 'FAILED'].includes(refund.refund_status)) {
        return res.status(400).json({ success: false, message: 'Cashfree refund status details are missing.' });
      }
      const paymentRecord = await Payment.findOne({
        'refunds.cashfreeRefundId': refund.refund_id,
        'refunds.status': 'Pending',
      });
      if (!paymentRecord) return res.status(200).json({ success: true, duplicate: true });
      const pendingRefund = paymentRecord.refunds.find((item) => item.cashfreeRefundId === refund.refund_id);
      const isSuccessful = refund.refund_status === 'SUCCESS';
      const session = await mongoose.startSession();
      let updated;
      try {
        await session.withTransaction(async () => {
          updated = await Payment.findOneAndUpdate(
            {
              _id: paymentRecord._id,
              refunds: { $elemMatch: { cashfreeRefundId: refund.refund_id, status: 'Pending' } },
            },
            {
              $set: {
                'refunds.$.status': isSuccessful ? 'Paid' : 'Failed',
                'refunds.$.updatedAt': new Date(),
              },
              $inc: {
                refundAmountReserved: -pendingRefund.amount,
                ...(isSuccessful ? { refundAmount: pendingRefund.amount } : {}),
              },
            },
            { returnDocument: 'after', session }
          );
          if (!updated || !isSuccessful) return;
          if (updated.refundAmount >= updated.amount) {
            updated.status = 'Refunded';
            updated.refundDate = new Date();
            await updated.save({ session });
            await Booking.updateOne(
              { _id: updated.bookingId, customerId: updated.customerId },
              { $set: { paymentStatus: 'Refunded' } },
              { session }
            );
            await Commission.updateOne(
              { bookingId: updated.bookingId },
              { $set: { paymentStatus: 'Refunded' } },
              { session }
            );
          }
        });
      } finally {
        await session.endSession();
      }
      return res.status(200).json({ success: true, duplicate: !updated });
    }
    return res.status(200).json({ success: true, ignored: true });
  }
  const orderId = event.data?.order?.order_id;
  const paymentData = event.data?.payment;
  if (typeof orderId !== 'string' || paymentData?.payment_status !== 'SUCCESS') {
    return res.status(400).json({ success: false, message: 'Cashfree payment success details are missing.' });
  }

  const payment = await Payment.findOne({ cashfreeOrderId: orderId });
  if (!payment) {
    const subscription = await Subscription.findOne({ cashfreeOrderId: orderId });
    if (!subscription) {
      console.warn('Cashfree payment webhook referenced an unknown order.');
      return res.status(200).json({ success: true, ignored: true });
    }
    if (subscription.status === 'Active' && subscription.paymentStatus === 'Paid') {
      return res.status(200).json({ success: true, duplicate: true });
    }
    const order = await getCashfreeOrder(orderId);
    if (
      order.order_status !== 'PAID' ||
      order.order_currency !== 'INR' ||
      Number(order.order_amount) !== Number(subscription.price)
    ) {
      return res.status(409).json({ success: false, message: 'Cashfree membership order did not match the recorded plan price.' });
    }
    const session = await mongoose.startSession();
    let activated;
    try {
      await session.withTransaction(async () => {
        const startDate = new Date();
        activated = await Subscription.findOneAndUpdate(
          { _id: subscription._id, status: 'Pending', paymentStatus: 'Pending' },
          {
            $set: {
              status: 'Active',
              paymentStatus: 'Paid',
              isActive: true,
              startDate,
              endDate: new Date(startDate.getTime() + subscription.durationDays * 86400000),
              transactionId: String(paymentData.cf_payment_id || ''),
            },
          },
          { returnDocument: 'after', session }
        );
      });
    } finally {
      await session.endSession();
    }
    if (activated) await notifyMembershipPaid(activated);
    return res.status(200).json({ success: true, duplicate: !activated });
  }
  if (payment.status === 'Paid') return res.status(200).json({ success: true, duplicate: true });

  const order = await getCashfreeOrder(orderId);
  if (
    order.order_status !== 'PAID' ||
    order.order_currency !== payment.currency ||
    Number(order.order_amount) !== Number(payment.amount)
  ) {
    return res.status(409).json({ success: false, message: 'Cashfree order details did not match the recorded payment.' });
  }

  const session = await mongoose.startSession();
  let updatedPayment;
  try {
    await session.withTransaction(async () => {
      updatedPayment = await Payment.findOneAndUpdate(
        { _id: payment._id, status: { $in: ['Pending', 'Failed'] } },
        {
          $set: {
            status: 'Paid',
            paymentDate: new Date(),
            paidAt: new Date(),
            cashfreePaymentId: String(paymentData.cf_payment_id || ''),
            easySplitStatus: 'Pending',
            easySplitNextAttemptAt: new Date(Date.now() + 2 * 60 * 1000),
          },
        },
        { returnDocument: 'after', session }
      );
      if (!updatedPayment) return;

      const booking = await Booking.findOneAndUpdate(
        { _id: payment.bookingId, customerId: payment.customerId },
        { $set: { paymentStatus: 'Paid' } },
        { returnDocument: 'after', session }
      );
      if (!booking) throw new Error('Paid Cashfree order is not linked to its booking.');
      await Commission.updateOne(
        { bookingId: booking._id },
        { $set: { paymentStatus: 'Paid' } },
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  if (!updatedPayment) return res.status(200).json({ success: true, duplicate: true });
  await createNotifications([{
    userId: payment.customerId,
    type: 'Payment Successful',
    title: 'Payment received',
    message: `Payment for booking ${payment.bookingId} was received.`,
    bookingId: payment.bookingId,
  }]);
  return res.status(200).json({ success: true });
});

export const initiateCashfreeRefund = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { amount, note = '' } = req.body || {};
  const refundAmount = Number(amount);
  if (!mongoose.isValidObjectId(id) || !Number.isFinite(refundAmount) || refundAmount <= 0 ||
      typeof note !== 'string' || note.trim().length > 100) {
    return res.status(400).json({ success: false, message: 'Enter a valid payment ID, refund amount, and optional note.' });
  }
  const refundId = `ocs-refund-${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const payment = await Payment.findOneAndUpdate(
    {
      _id: id,
      paymentMethod: 'Online Payment',
      status: 'Paid',
      $expr: {
        $lte: [
          {
            $add: [
              { $ifNull: ['$refundAmount', 0] },
              { $ifNull: ['$refundAmountReserved', 0] },
              refundAmount,
            ],
          },
          '$amount',
        ],
      },
    },
    {
      $inc: { refundAmountReserved: refundAmount },
      $push: {
        refunds: {
          cashfreeRefundId: refundId,
          amount: refundAmount,
          status: 'Pending',
          note: note.trim(),
        },
      },
    },
    { returnDocument: 'after' }
  );
  if (!payment) {
    return res.status(409).json({ success: false, message: 'Payment is not refundable or the requested amount exceeds the remaining balance.' });
  }
  try {
    await createCashfreeRefund({
      orderId: payment.cashfreeOrderId,
      refundId,
      amount: refundAmount,
      note: note.trim(),
      idempotencyKey: refundId,
    });
  } catch (error) {
    await Payment.updateOne(
      { _id: payment._id, 'refunds.cashfreeRefundId': refundId, 'refunds.status': 'Pending' },
      {
        $set: { 'refunds.$.status': 'Failed', 'refunds.$.updatedAt': new Date() },
        $inc: { refundAmountReserved: -refundAmount },
      }
    );
    throw error;
  }
  return res.status(202).json({ success: true, refundId, status: 'Pending' });
});

export const updatePaymentStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const validStatuses = ['Pending', 'Paid', 'Failed', 'Refunded'];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid status',
    });
  }

  const currentPayment = await Payment.findById(id);
  if (!currentPayment) {
    return res.status(404).json({
      success: false,
      message: 'Payment not found',
    });
  }
  if (status === 'Paid' && currentPayment.paymentMethod !== 'Cash on Service') {
    return res.status(409).json({ success: false, message: 'Online payments require verified provider confirmation.' });
  }
  const payment = await Payment.findByIdAndUpdate(
    id,
    {
      status,
      paymentDate: status === 'Paid' ? Date.now() : currentPayment.paymentDate,
      updatedAt: Date.now(),
    },
    { returnDocument: 'after' }
  );

  // Update booking payment status
  const booking = await Booking.findById(payment.bookingId);
  if (booking) {
    booking.paymentStatus = status;
    await booking.save();
    await Commission.updateOne(
      { bookingId: booking._id },
      { $set: { paymentStatus: status === 'Paid' ? 'Paid' : status === 'Refunded' ? 'Refunded' : 'Pending' } }
    );
  }

  res.status(200).json({
    success: true,
    message: 'Payment status updated',
    payment,
  });
});
