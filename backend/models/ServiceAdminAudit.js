import mongoose from 'mongoose';

const serviceAdminAuditSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true, immutable: true },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
      immutable: true,
    },
    adminId: { type: String, required: true, immutable: true },
    action: {
      type: String,
      enum: ['created', 'updated', 'approved', 'rejected', 'activated', 'deactivated', 'suspended', 'unsuspended', 'deleted'],
      required: true,
      immutable: true,
    },
    reason: { type: String, maxlength: 500, default: '', immutable: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null, immutable: true },
    after: { type: mongoose.Schema.Types.Mixed, required: true, immutable: true },
  },
  { timestamps: true }
);

serviceAdminAuditSchema.index({ serviceId: 1, createdAt: -1 }, { name: 'service_admin_audit_history' });
serviceAdminAuditSchema.index({ adminId: 1, createdAt: -1 }, { name: 'admin_service_audit_history' });

const appendOnlyError = () => {
  throw new mongoose.Error('Service admin audit records are append-only');
};

serviceAdminAuditSchema.pre('updateOne', appendOnlyError);
serviceAdminAuditSchema.pre('updateMany', appendOnlyError);
serviceAdminAuditSchema.pre('findOneAndUpdate', appendOnlyError);
serviceAdminAuditSchema.pre('replaceOne', appendOnlyError);
serviceAdminAuditSchema.pre('deleteOne', appendOnlyError);
serviceAdminAuditSchema.pre('deleteMany', appendOnlyError);
serviceAdminAuditSchema.pre('save', function enforceAppendOnly(next) {
  if (!this.isNew) return next(new mongoose.Error('Service admin audit records are append-only'));
  return next();
});

export default mongoose.model('ServiceAdminAudit', serviceAdminAuditSchema);
