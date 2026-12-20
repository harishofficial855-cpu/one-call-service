import mongoose from 'mongoose';

const categoryLandingPageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      maxlength: 120,
    },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    heroTitle: { type: String, trim: true, maxlength: 140, default: '' },
    heroDescription: { type: String, trim: true, maxlength: 500, default: '' },
    bannerImage: { type: String, trim: true, maxlength: 500, default: '' },
    icon: { type: String, trim: true, maxlength: 40, default: '' },
    displayOrder: { type: Number, min: 0, default: 0 },
    published: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'categorylandingpages' }
);

categoryLandingPageSchema.index({ published: 1, displayOrder: 1, name: 1 });

export default mongoose.model('CategoryLandingPage', categoryLandingPageSchema);
