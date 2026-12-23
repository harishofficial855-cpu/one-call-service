import mongoose from 'mongoose';

const serviceCategorySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  slug: { type: String, required: true, trim: true, lowercase: true },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

serviceCategorySchema.index({ slug: 1 }, { unique: true, name: 'unique_service_category_slug' });

export default mongoose.model('ServiceCategory', serviceCategorySchema);
