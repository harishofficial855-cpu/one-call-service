import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MembershipPlan',
      default: null,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    planName: {
      type: String,
      default: 'ONE CALL SERVICE SUBSCRIPTION',
    },
    price: {
      type: Number,
      default: 549,
    },
    durationDays: { type: Number, min: 1, max: 3650, default: 30 },
    benefits: {
      type: [String],
      default: [
        'Priority booking',
        'Special service discounts',
        'Member-only offers',
        'Faster support',
        'Exclusive deals',
      ],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ['Pending', 'Active', 'Expired', 'Cancelled'],
      default: 'Active',
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
      default: 'Paid',
    },
    discountPercent: { type: Number, min: 0, max: 100, default: 0 },
    maxDiscount: { type: Number, min: 0, default: null },
    maxDiscountUses: { type: Number, min: 0, default: 0 },
    discountUsesUsed: { type: Number, min: 0, default: 0 },
    cashfreeOrderId: { type: String, unique: true, sparse: true },
    cashfreeIdempotencyKey: { type: String, select: false },
    paymentSessionId: { type: String, select: false },
    startDate: {
      type: Date,
      default: Date.now,
    },
    endDate: {
      type: Date,
      default: () => new Date(+new Date() + 30 * 24 * 60 * 60 * 1000),
    },
    transactionId: String,
    renewalDate: Date,
    autoRenew: {
      type: Boolean,
      default: false,
    },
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

subscriptionSchema.index({ userId: 1, status: 1, endDate: -1 });

export default mongoose.model('Subscription', subscriptionSchema);
