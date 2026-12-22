import mongoose from 'mongoose';
import { SERVICE_CATEGORIES } from './Service.js';

export const PROVIDER_SERVICE_CATEGORIES = [...new Set([
  'Plumber',
  'House Cleaning',
  'Water Tank Cleaning',
  'Painting Service',
  'Home Construction',
  'Electronics Repair Service',
  'Electrical Services',
  'Haircut',
  'Mutton Cutter',
  "Women's Haircut",
  ...SERVICE_CATEGORIES,
])];

const providerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    serviceCategory: {
      type: String,
      trim: true,
      maxlength: 80,
      required: true,
    },
    experience: String,
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    specialization: [String],
    location: {
      type: String,
      required: true,
    },
    serviceLocations: [String],
    availability: {
      monday: { start: String, end: String },
      tuesday: { start: String, end: String },
      wednesday: { start: String, end: String },
      thursday: { start: String, end: String },
      friday: { start: String, end: String },
      saturday: { start: String, end: String },
      sunday: { start: String, end: String },
    },
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
    },
    totalEarnings: {
      type: Number,
      default: 0,
    },
    completedJobs: {
      type: Number,
      default: 0,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    registrationPaymentStatus: {
      type: String,
      enum: ['NotRequired', 'Pending', 'Paid', 'Failed'],
      default: 'NotRequired',
    },
    registrationPaidAt: Date,
    cashfreeVendorId: { type: String, trim: true, default: '' },
    cashfreeVendorStatus: {
      type: String,
      enum: ['NotConfigured', 'Pending', 'Active', 'Rejected', 'Blocked'],
      default: 'NotConfigured',
    },
    cashfreeVendorIdempotencyKey: { type: String, select: false },
    cashfreeVendorUpdatedAt: Date,
    isActive: {
      type: Boolean,
      default: true,
    },
    bankDetails: {
      accountNumber: String,
      ifsc: String,
      accountHolderName: String,
      upiVpa: String,
    },
    documents: {
      aadhar: String,
      pan: String,
      license: String,
      passport: String,
      voterId: String,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export default mongoose.model('Provider', providerSchema);
