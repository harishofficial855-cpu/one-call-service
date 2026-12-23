import mongoose from 'mongoose';

const breakSchema = new mongoose.Schema({
  start: { type: String, required: true },
  end: { type: String, required: true },
}, { _id: false });

const daySchema = new mongoose.Schema({
  available: { type: Boolean, default: false },
  start: { type: String, default: '' },
  end: { type: String, default: '' },
  breaks: { type: [breakSchema], default: [] },
}, { _id: false });

const providerAvailabilitySchema = new mongoose.Schema({
  providerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Provider',
    required: true,
    unique: true,
  },
  timezone: { type: String, default: 'Asia/Kolkata' },
  durationMinutes: { type: Number, min: 15, max: 480, default: 60 },
  slotIntervalMinutes: { type: Number, min: 15, max: 240, default: 30 },
  temporarilyDisabled: { type: Boolean, default: false },
  schedule: {
    sunday: { type: daySchema, default: () => ({ available: false }) },
    monday: { type: daySchema, default: () => ({ available: false }) },
    tuesday: { type: daySchema, default: () => ({ available: false }) },
    wednesday: { type: daySchema, default: () => ({ available: false }) },
    thursday: { type: daySchema, default: () => ({ available: false }) },
    friday: { type: daySchema, default: () => ({ available: false }) },
    saturday: { type: daySchema, default: () => ({ available: false }) },
  },
}, { timestamps: true });

providerAvailabilitySchema.index({ providerId: 1 });

export default mongoose.model('ProviderAvailability', providerAvailabilitySchema);
