import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: [
        'Booking Created',
        'Provider Registration',
        'Provider Registration Paid',
        'Provider Rejected',
        'Booking Confirmed',
        'Provider Assigned',
        'Provider On The Way',
        'Service Started',
        'Service Completed',
        'Booking Cancelled',
        'Payment Successful',
        'Booking Expired',
        'Booking Reminder',
        'Inspection Quotation',
        'New Review',
      ],
      required: true,
    },
    title: String,
    message: String,
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    data: mongoose.Schema.Types.Mixed,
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

export default mongoose.model('Notification', notificationSchema);
