import mongoose from 'mongoose';

const providerSlotLockSchema = new mongoose.Schema({
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true },
  date: { type: Date, required: true },
  bucketMinute: { type: Number, required: true, min: 0, max: 1439 },
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
}, { timestamps: true });

providerSlotLockSchema.index(
  { providerId: 1, date: 1, bucketMinute: 1 },
  { unique: true, name: 'unique_provider_booking_time_bucket' }
);
providerSlotLockSchema.index({ bookingId: 1 });

export default mongoose.model('ProviderSlotLock', providerSlotLockSchema);
