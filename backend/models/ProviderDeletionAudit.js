import mongoose from 'mongoose';

const providerDeletionAuditSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true, immutable: true },
    providerIdentityHash: { type: String, required: true, immutable: true, index: true },
    adminId: { type: String, required: true, immutable: true },
    deletedProfileCount: { type: Number, required: true, min: 0, immutable: true },
    deletedServiceCount: { type: Number, required: true, min: 0, immutable: true },
    deletedUploadCount: { type: Number, required: true, min: 0, immutable: true },
  },
  { timestamps: true }
);

const appendOnlyError = () => {
  throw new mongoose.Error('Provider deletion audit records are append-only');
};

providerDeletionAuditSchema.pre('updateOne', appendOnlyError);
providerDeletionAuditSchema.pre('updateMany', appendOnlyError);
providerDeletionAuditSchema.pre('findOneAndUpdate', appendOnlyError);
providerDeletionAuditSchema.pre('replaceOne', appendOnlyError);
providerDeletionAuditSchema.pre('deleteOne', appendOnlyError);
providerDeletionAuditSchema.pre('deleteMany', appendOnlyError);
providerDeletionAuditSchema.pre('save', function enforceAppendOnly() {
  if (!this.isNew) throw new mongoose.Error('Provider deletion audit records are append-only');
});

export default mongoose.model('ProviderDeletionAudit', providerDeletionAuditSchema);
