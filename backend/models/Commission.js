import mongoose from 'mongoose';

const commissionSchema = new mongoose.Schema({
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  bookingAmount: { type: Number, required: true, min: 0 },
  commissionRate: { type: Number, required: true, min: 0, max: 100, default: 10 },
  platformCommission: { type: Number, required: true, min: 0 },
  providerEarnings: { type: Number, required: true, min: 0 },
  paymentStatus: { type: String, enum: ['Pending', 'Paid', 'Refunded'], default: 'Pending' },
  settlementStatus: { type: String, enum: ['Pending', 'Split', 'Settled', 'Failed'], default: 'Pending' },
  settledAt: Date,
}, { timestamps: true });

commissionSchema.index({ bookingId: 1 }, { unique: true });
commissionSchema.index({ providerId: 1, settlementStatus: 1 });

export default mongoose.model('Commission', commissionSchema);
