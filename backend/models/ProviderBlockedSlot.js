import mongoose from 'mongoose';

const providerBlockedSlotSchema = new mongoose.Schema({
  providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true },
  date: { type: Date, required: true },
  timeSlot: { type: String, default: '' },
  reason: { type: String, trim: true, maxlength: 500, default: '' },
}, { timestamps: true });

providerBlockedSlotSchema.index(
  { providerId: 1, date: 1, timeSlot: 1 },
  { unique: true, name: 'unique_provider_blocked_slot' }
);

export default mongoose.model('ProviderBlockedSlot', providerBlockedSlotSchema);
