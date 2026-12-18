import mongoose from 'mongoose';

const providerServiceVerificationAuditSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true },
    verificationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProviderServiceVerification',
      required: true,
      immutable: true,
    },
    providerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    adminId: {
      type: String,
      required: true,
      immutable: true,
    },
    action: {
      type: String,
      enum: ['created', 'draft_updated', 'submitted', 'approved', 'rejected', 'revoked'],
      required: true,
      immutable: true,
    },
    previousStatus: { type: String, default: null, immutable: true },
    newStatus: { type: String, required: true, immutable: true },
    previousRevision: { type: Number, default: null, immutable: true },
    newRevision: { type: Number, required: true, immutable: true },
    selectedServiceIdsBefore: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      immutable: true,
    }],
    selectedServiceIdsAfter: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      immutable: true,
    }],
    evidenceReferenceHash: { type: String, maxlength: 64, default: '', immutable: true },
    evidenceNotesHash: { type: String, maxlength: 64, default: '', immutable: true },
    actorRole: { type: String, enum: ['admin'], default: 'admin', immutable: true },
    requestId: { type: String, maxlength: 128, default: '', immutable: true },
  },
  { timestamps: true }
);

providerServiceVerificationAuditSchema.index(
  { verificationId: 1, createdAt: -1 },
  { name: 'verification_audit_history' }
);
providerServiceVerificationAuditSchema.index(
  { providerUserId: 1, createdAt: -1 },
  { name: 'provider_audit_history' }
);
providerServiceVerificationAuditSchema.index(
  { adminId: 1, createdAt: -1 },
  { name: 'admin_audit_history' }
);
providerServiceVerificationAuditSchema.index(
  { eventId: 1 },
  { unique: true, name: 'audit_event_idempotency' }
);

const appendOnlyError = () => {
  throw new mongoose.Error('Provider verification audit records are append-only');
};

providerServiceVerificationAuditSchema.pre('updateOne', appendOnlyError);
providerServiceVerificationAuditSchema.pre('updateMany', appendOnlyError);
providerServiceVerificationAuditSchema.pre('findOneAndUpdate', appendOnlyError);
providerServiceVerificationAuditSchema.pre('replaceOne', appendOnlyError);
providerServiceVerificationAuditSchema.pre('deleteOne', appendOnlyError);
providerServiceVerificationAuditSchema.pre('deleteMany', appendOnlyError);
providerServiceVerificationAuditSchema.pre('save', function enforceAppendOnly(next) {
  if (!this.isNew) return next(new mongoose.Error('Provider verification audit records are append-only'));
  return next();
});

export default mongoose.model('ProviderServiceVerificationAudit', providerServiceVerificationAuditSchema);
