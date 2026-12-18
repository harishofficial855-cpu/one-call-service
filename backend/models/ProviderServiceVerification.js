import mongoose from 'mongoose';

const providerServiceVerificationSchema = new mongoose.Schema(
  {
    providerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    providerProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      default: null,
    },
    selectedServiceIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
    }],
    primaryServiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      default: null,
    },
    status: {
      type: String,
      enum: ['draft', 'pending', 'approved', 'rejected', 'revoked'],
      default: 'draft',
    },
    publicationStatus: {
      type: String,
      enum: ['draft', 'published', 'revoked'],
      default: 'draft',
    },
    evidenceType: {
      type: String,
      enum: ['provider_confirmation', 'admin_document', 'registration_record'],
      default: 'provider_confirmation',
    },
    evidenceReference: { type: String, trim: true, maxlength: 500, default: '' },
    evidenceReferenceHash: { type: String, trim: true, maxlength: 64, default: '' },
    evidenceNotes: { type: String, trim: true, maxlength: 2000, default: '' },
    revision: { type: Number, default: 1, min: 1 },
    approvedByAdminId: {
      type: String,
      default: null,
    },
    approvedAt: { type: Date, default: null },
    rejectedByAdminId: {
      type: String,
      default: null,
    },
    rejectedAt: { type: Date, default: null },
    revokedByAdminId: {
      type: String,
      default: null,
    },
    revokedAt: { type: Date, default: null },
    createdByAdminId: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

providerServiceVerificationSchema.index(
  { providerUserId: 1 },
  { unique: true, name: 'one_verification_per_provider' }
);
providerServiceVerificationSchema.index(
  { status: 1, publicationStatus: 1, updatedAt: -1 },
  { name: 'verification_publication_state' }
);
providerServiceVerificationSchema.index(
  { selectedServiceIds: 1, status: 1 },
  { name: 'verification_services' }
);
providerServiceVerificationSchema.index(
  { approvedByAdminId: 1, approvedAt: -1 },
  { sparse: true, name: 'verification_approval_history' }
);

providerServiceVerificationSchema.pre('validate', function validateVerification() {
  if (this.selectedServiceIds?.length) {
    const uniqueIds = new Set(this.selectedServiceIds.map((id) => id.toString()));
    if (uniqueIds.size !== this.selectedServiceIds.length) {
      throw new mongoose.Error.ValidationError(this);
    }
  }
  if (this.primaryServiceId &&
      !this.selectedServiceIds?.some((id) => id.toString() === this.primaryServiceId.toString())) {
    throw new mongoose.Error.ValidationError(this);
  }
  if (this.status === 'approved' && this.publicationStatus !== 'published') {
    throw new mongoose.Error.ValidationError(this);
  }
  if (this.status !== 'approved' && this.publicationStatus === 'published') {
    throw new mongoose.Error.ValidationError(this);
  }
});

export default mongoose.model('ProviderServiceVerification', providerServiceVerificationSchema);
