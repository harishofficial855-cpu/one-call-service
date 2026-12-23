import Payment from '../models/Payment.js';
import Booking from '../models/Booking.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import mongoose from 'mongoose';
import Commission from '../models/Commission.js';

export const createPayment = asyncHandler(async (req, res) => {
  const { bookingId, paymentMethod = 'Cash on Service' } = req.body || {};
  if (!mongoose.isValidObjectId(bookingId)) {
    return res.status(400).json({ success: false, message: 'A valid booking ID is required.' });
  }
  if (paymentMethod !== 'Cash on Service') {
    return res.status(503).json({
      success: false,
      message: 'Online service payments are not configured. No payment has been recorded.',
    });
  }

  const booking = await Booking.findOne({ _id: bookingId, customerId: req.user.id });
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found for this customer.' });
  }
  if (booking.status === 'Cancelled') {
    return res.status(409).json({ success: false, message: 'A cancelled booking cannot be paid.' });
  }
  if (booking.paymentStatus === 'Paid') {
    return res.status(409).json({ success: false, message: 'This booking has already been paid.' });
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

  const filter = status ? { status } : {};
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
