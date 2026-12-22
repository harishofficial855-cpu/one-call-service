import mongoose from 'mongoose';

const membershipPlanSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  price: { type: Number, required: true, min: 0 },
  durationDays: { type: Number, required: true, min: 1, max: 3650, default: 30 },
  discountPercent: { type: Number, required: true, min: 0, max: 100, default: 0 },
  maxDiscount: { type: Number, min: 0, default: null },
  maxDiscountUses: { type: Number, min: 0, default: 0 },
  benefits: { type: [String], default: [] },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

membershipPlanSchema.index({ isActive: 1, price: 1 });

export default mongoose.model('MembershipPlan', membershipPlanSchema);
