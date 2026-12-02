import mongoose from 'mongoose';

const leadSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true, maxlength: 64 },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    providerName: { type: String, required: true, maxlength: 160 },
    serviceCategory: { type: String, required: true, maxlength: 100 },
    location: { type: String, default: '', maxlength: 200 },
    sessionId: { type: String, required: true, maxlength: 128 },
    action: { type: String, enum: ['CALL_CLICK', 'WHATSAPP_CLICK'], required: true, index: true },
    occurredAt: { type: Date, required: true, default: Date.now, index: true },
    sourcePage: { type: String, required: true, maxlength: 200 },
    notificationStatus: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending' },
    providerNotificationStatus: { type: String, enum: ['skipped', 'pending', 'sent', 'failed'], default: 'skipped' },
  },
  { timestamps: true }
);

leadSchema.index({ serviceCategory: 1, occurredAt: -1 });
leadSchema.index({ location: 1, occurredAt: -1 });
leadSchema.index({ serviceId: 1, occurredAt: -1 });

export default mongoose.model('Lead', leadSchema);
