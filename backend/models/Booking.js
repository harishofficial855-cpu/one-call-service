import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      unique: true,
      required: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      default: null,
    },
    eligibleProviderIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
    }],
    rejectedProviderIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
    }],
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    serviceName: String,
    category: String,
    date: {
      type: Date,
      required: true,
    },
    timeSlot: {
      type: String,
      required: true,
    },
    location: {
      street: String,
      area: String,
      city: String,
      pincode: String,
      landmark: String,
    },
    customerDetails: {
      fullName: String,
      phone: String,
      email: String,
    },
    serviceAmount: {
      type: Number,
      required: true,
    },
    inspectionCharge: { type: Number, min: 0, default: 0 },
    discount: {
      type: Number,
      default: 0,
    },
    membershipSubscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subscription', default: null },
    finalAmount: {
      type: Number,
      required: true,
    },
    commissionRate: { type: Number, min: 0, max: 100, default: 10 },
    reminder24hSentAt: Date,
    reminder2hSentAt: Date,
    quotationHistory: [{
      amount: { type: Number, min: 0, required: true },
      note: { type: String, trim: true, maxlength: 2000, default: '' },
      submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true },
      submittedAt: { type: Date, default: Date.now },
      status: { type: String, enum: ['Pending', 'Accepted', 'Rejected'], default: 'Pending' },
      respondedAt: Date,
    }],
    approvedQuotationAmount: { type: Number, min: 0, default: null },
    instructions: String,
    status: {
      type: String,
      enum: ['Pending', 'Accepted', 'Confirmed', 'Rejected', 'Provider Assigned', 'On The Way', 'Service Started', 'Completed', 'Cancelled'],
      default: 'Pending',
    },
    activeSlot: { type: Boolean, default: true },
    slotReserved: { type: Boolean, default: false },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
      default: 'Pending',
    },
    paymentMethod: {
      type: String,
      enum: ['Cash on Service', 'Online Payment'],
      default: 'Cash on Service',
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      default: null,
    },
    review: String,
    cancelReason: String,
    completedAt: Date,
  },
  { timestamps: true }
);

// Auto-generate booking ID
bookingSchema.pre('save', async function generateBookingId() {
  if (this.isNew && !this.bookingId) {
    const year = new Date().getFullYear();
    this.bookingId = `OCS-${year}-${this._id.toString().toUpperCase()}`;
  }
});

bookingSchema.index(
  { customerId: 1, serviceId: 1, date: 1, timeSlot: 1 },
  { unique: true, partialFilterExpression: { activeSlot: true }, name: 'unique_active_customer_service_slot' }
);
bookingSchema.index(
  { providerId: 1, date: 1, timeSlot: 1 },
  { unique: true, partialFilterExpression: { slotReserved: true }, name: 'unique_reserved_provider_slot' }
);
bookingSchema.index({ eligibleProviderIds: 1, status: 1 });
bookingSchema.index({ status: 1, createdAt: 1, activeSlot: 1 }, { name: 'pending_booking_expiry' });
bookingSchema.index({ status: 1, date: 1, timeSlot: 1 }, { name: 'booking_reminder_scan' });

export default mongoose.model('Booking', bookingSchema);
