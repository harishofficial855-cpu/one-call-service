import mongoose from 'mongoose';

const providerPhoneVerificationSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

providerPhoneVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('ProviderPhoneVerification', providerPhoneVerificationSchema);
