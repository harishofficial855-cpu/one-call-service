import mongoose from 'mongoose';
import { HOSPITAL_SERVICE_NAMES } from './hospitalServiceCatalog.js';

export const HOSPITAL_REQUEST_STATUSES = [
  'Pending',
  'Under Review',
  'Provider Assigned',
  'In Progress',
  'Completed',
  'Cancelled',
];

export const HOSPITAL_REQUEST_PRIORITIES = ['Normal', 'Urgent', 'Emergency'];

const requestedServiceSchema = new mongoose.Schema(
  {
    serviceName: { type: String, required: true, enum: HOSPITAL_SERVICE_NAMES },
    quantity: { type: Number, required: true, min: 1, max: 100000 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { _id: false }
);

const hospitalRequestSchema = new mongoose.Schema(
  {
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      required: true,
      index: true,
    },
    hospitalName: { type: String, required: true, trim: true, maxlength: 160 },
    hospitalEmail: { type: String, required: true, trim: true, lowercase: true },
    hospitalPhone: { type: String, required: true, trim: true, maxlength: 30 },
    contactPerson: { type: String, required: true, trim: true, maxlength: 120 },
    hospitalLocation: { type: String, required: true, trim: true, maxlength: 500 },
    services: {
      type: [requestedServiceSchema],
      required: true,
      validate: {
        validator: (services) => services.length > 0 && services.length <= HOSPITAL_SERVICE_NAMES.length,
        message: 'Select at least one valid hospital service',
      },
    },
    requirementDescription: { type: String, trim: true, maxlength: 3000, default: '' },
    requiredDate: { type: Date, required: true },
    priority: { type: String, enum: HOSPITAL_REQUEST_PRIORITIES, default: 'Normal' },
    status: { type: String, enum: HOSPITAL_REQUEST_STATUSES, default: 'Pending' },
    assignedProvider: {
      name: { type: String, trim: true, maxlength: 120, default: '' },
      phone: { type: String, trim: true, maxlength: 30, default: '' },
    },
  },
  { timestamps: true }
);

export default mongoose.model('HospitalRequest', hospitalRequestSchema);
