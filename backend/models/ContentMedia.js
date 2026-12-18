import mongoose from 'mongoose';

const contentMediaSchema = new mongoose.Schema(
  {
    kind: {
      type: String,
      enum: ['promotional-video', 'customer-review-video', 'service-image'],
      required: true,
    },
    gridFsId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    title: { type: String, trim: true, maxlength: 160, default: '' },
    customerName: { type: String, trim: true, maxlength: 120, default: '' },
    consentConfirmed: { type: Boolean, default: false },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      default: null,
    },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },
    published: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

contentMediaSchema.index({ kind: 1, published: 1, order: 1 });
contentMediaSchema.index({ serviceId: 1, kind: 1 });

export default mongoose.model('ContentMedia', contentMediaSchema);
