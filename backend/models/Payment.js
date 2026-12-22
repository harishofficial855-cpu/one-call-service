import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    paymentMethod: {
      type: String,
      enum: ['Cash on Service', 'Online Payment', 'Card', 'UPI'],
      default: 'Cash on Service',
    },
    transactionId: String,
    status: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
      default: 'Pending',
    },
    razorpayOrderId: String,
    razorpayPaymentId: String,
    razorpaySignature: String,
    cashfreeOrderId: { type: String, unique: true, sparse: true },
    cashfreeCfOrderId: String,
    cashfreePaymentId: String,
    cashfreeIdempotencyKey: { type: String, select: false },
    paymentSessionId: { type: String, select: false },
    paidAt: Date,
    easySplitStatus: {
      type: String,
      enum: ['NotApplicable', 'Pending', 'Processing', 'Split', 'Failed'],
      default: 'NotApplicable',
    },
    easySplitAttemptCount: { type: Number, default: 0, min: 0 },
    easySplitIdempotencyKey: { type: String, select: false },
    easySplitNextAttemptAt: Date,
    easySplitLastError: { type: String, maxlength: 500, default: '' },
    refunds: [{
      cashfreeRefundId: { type: String, required: true },
      amount: { type: Number, required: true, min: 0 },
      status: { type: String, enum: ['Pending', 'Paid', 'Failed'], default: 'Pending' },
      note: { type: String, maxlength: 100, default: '' },
      createdAt: { type: Date, default: Date.now },
      updatedAt: Date,
    }],
    refundAmountReserved: { type: Number, default: 0, min: 0 },
    paymentDate: Date,
    refundDate: Date,
    refundAmount: {
      type: Number,
      default: 0,
    },
    notes: String,
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

paymentSchema.index(
  { bookingId: 1, paymentMethod: 1 },
  { unique: true, partialFilterExpression: { paymentMethod: 'Online Payment' }, name: 'one_online_payment_per_booking' }
);

export default mongoose.model('Payment', paymentSchema);
