import mongoose from 'mongoose';

const SERVICE_CATEGORIES = [
  'Haircut', 'Women Haircut', 'Plumber', 'Electrician',
  'Electrical Services',
  'Water Tank Cleaning', 'House Cleaning', 'Painting Service', 'Electronics Repair Service',
  'Home Construction', 'Electrical Services', 'Mutton Cutter', "Women's Haircut",
  'Reels / Event Video Shoot', 'Chef', 'Security', 'Water Can', 'Tent Service',
  'Goat Cutter', 'Chicken Cutter', 'Yoga & Diet Teacher',
  'Nurse', 'Physiotherapy', 'Food Diet Teacher', 'Caretaker', 'Other',
];

const serviceSchema = new mongoose.Schema(
  {
    // Core service info
    name: { type: String, required: [true, 'Service name is required'], trim: true },
    category: { type: String, required: [true, 'Category is required'], trim: true, maxlength: 80 },
    description: { type: String, maxlength: [9000, 'Description cannot exceed 9000 characters'] },
    basePrice: { type: Number, required: [true, 'Price is required'], min: 0 },
    originalPrice: { type: Number, min: 0, default: null },
    discountPercent: { type: Number, min: 0, max: 100, default: 0 },
    commissionPercent: { type: Number, min: 0, max: 100, default: 10 },
    priceType: {
      type: String,
      enum: ['Fixed', 'Starting', 'Inspection'],
      default: 'Starting',
    },
    inspectionCharge: { type: Number, min: 0, default: 0 },
    durationMinutes: { type: Number, min: 15, max: 480, default: 60 },
    image: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
    archivedAt: { type: Date, default: null },
    approvalStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: 'Approved',
    },
    moderationStatus: {
      type: String,
      enum: ['Active', 'Suspended'],
      default: 'Active',
    },
    rejectionReason: { type: String, maxlength: 500, default: '' },
    suspensionReason: { type: String, maxlength: 500, default: '' },
    reviewedByAdminId: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
    deletedByAdminId: { type: String, default: null },
    estimatedTime: { type: String, default: '' },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },

    // Provider info (set when a provider registers)
    providerName: { type: String, default: '' },
    phone: { type: String, default: '' },
    experience: { type: String, default: '' },
    serviceLocation: { type: String, default: '' },
    address: { type: String, default: '' },
    availableTime: { type: String, default: '' },
    profilePhoto: { type: String, default: '' },

    // Link to user account if registered via auth
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

serviceSchema.index({ createdBy: 1, isActive: 1, isDeleted: 1 });

export { SERVICE_CATEGORIES };
export default mongoose.model('Service', serviceSchema);
