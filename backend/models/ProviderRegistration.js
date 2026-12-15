import mongoose from 'mongoose';

const providerRegistrationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
      unique: true,
    },
    amount: {
      type: Number,
      required: true,
      enum: [1000],
      default: 1000,
    },
    currency: {
      type: String,
      required: true,
      enum: ['INR'],
      default: 'INR',
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Expired'],
      default: 'Pending',
      required: true,
    },
    approvalStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Pending',
      required: true,
    },
    cashfreeLinkId: {
      type: String,
      unique: true,
      sparse: true,
    },
    cashfreeCfLinkId: String,
    paymentUrl: String,
    paymentAmount: Number,
    cashfreePaymentId: String,
    transactionId: String,
    cashfreeOrderId: String,
    paymentEventType: String,
    paidAt: Date,
    publicReferenceHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
  },
  { timestamps: true }
);

export default mongoose.model('ProviderRegistration', providerRegistrationSchema);
