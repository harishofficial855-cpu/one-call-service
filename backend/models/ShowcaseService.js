import mongoose from 'mongoose';

const showcaseServiceSchema = new mongoose.Schema(
  {
    categoryPage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CategoryLandingPage',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 4000, default: '' },
    serviceCategory: { type: String, trim: true, maxlength: 80, default: 'Other' },
    gender: { type: String, enum: ['boys', 'girls', 'all'], default: 'all', index: true },
    price: { type: Number, required: true, min: 0 },
    image: { type: String, trim: true, maxlength: 500, default: '' },
    isActive: { type: Boolean, default: true, index: true },
    displayOrder: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true, collection: 'showcaseservices' }
);

showcaseServiceSchema.index({ categoryPage: 1, isActive: 1, displayOrder: 1 });

export default mongoose.model('ShowcaseService', showcaseServiceSchema);
