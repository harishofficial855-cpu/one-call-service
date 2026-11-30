import mongoose from 'mongoose';
import { HOSPITAL_SERVICE_NAMES } from './hospitalServiceCatalog.js';

export const HOSPITAL_PROVIDER_STATUSES = [
  'Pending',
  'Under Review',
  'Approved',
  'Rejected',
];

const assetSchema = new mongoose.Schema({
  filename: { type: String, required: true, maxlength: 255 },
  mimeType: {
    type: String,
    required: true,
    enum: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
  },
  size: { type: Number, required: true, min: 1, max: 1024 * 1024 },
  data: { type: String, required: true, select: false },
}, { _id: false });

const hospitalServiceProviderSchema = new mongoose.Schema({
  hospitalName: { type: String, required: true, trim: true, maxlength: 160 },
  authorizedPersonName: { type: String, required: true, trim: true, maxlength: 120 },
  contactPersonName: { type: String, required: true, trim: true, maxlength: 120 },
  mobileNumber: { type: String, required: true, trim: true, maxlength: 16 },
  whatsappNumber: { type: String, required: true, trim: true, maxlength: 16 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  businessAddress: { type: String, required: true, trim: true, maxlength: 1000 },
  city: { type: String, required: true, enum: ['Warangal', 'Hanamkonda'] },
  serviceCategory: { type: String, required: true, enum: HOSPITAL_SERVICE_NAMES },
  specificServicesOffered: { type: String, required: true, trim: true, maxlength: 2000 },
  serviceDescription: { type: String, required: true, trim: true, maxlength: 5000 },
  yearsOfExperience: { type: Number, required: true, min: 0, max: 80 },
  numberOfEmployees: { type: Number, required: true, min: 0, max: 100000 },
  serviceAvailability: { type: String, required: true, enum: ['24/7', 'Daytime', 'On Call'] },
  serviceCoverageArea: { type: String, required: true, trim: true, maxlength: 1000 },
  businessRegistrationNumber: { type: String, trim: true, maxlength: 100, default: '' },
  certificationDetails: { type: String, trim: true, maxlength: 1000, default: '' },
  businessLogo: { type: assetSchema, required: true },
  servicePhotos: {
    type: [assetSchema],
    required: true,
    validate: {
      validator: (photos) => Array.isArray(photos) && photos.length > 0,
      message: 'At least one service photo is required.',
    },
  },
  documents: { type: [assetSchema], default: [] },
  additionalInformation: { type: String, trim: true, maxlength: 3000, default: '' },
  status: { type: String, enum: HOSPITAL_PROVIDER_STATUSES, default: 'Pending' },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

hospitalServiceProviderSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('HospitalServiceProvider', hospitalServiceProviderSchema);
