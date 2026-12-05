import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

export const HOSPITAL_REQUIREMENT_OPTIONS = [
  'Medical Oxygen Supply',
  'Nurse Services',
  'Physiotherapy',
  'Plumber',
  'Electrical Services',
  'Medical Equipment Repair',
  'Water Tank Cleaning',
  'Other Hospital Requirements',
];

const hospitalSchema = new mongoose.Schema(
  {
    hospitalName: { type: String, required: true, trim: true, maxlength: 160 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email'],
    },
    password: { type: String, required: true, minlength: 8, select: false },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    address: { type: String, required: true, trim: true, maxlength: 500 },
    contactPerson: { type: String, required: true, trim: true, maxlength: 120 },
    requiredServices: {
      type: [{ type: String, enum: HOSPITAL_REQUIREMENT_OPTIONS }],
      default: [],
    },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    approvalStatus: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Approved' },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

hospitalSchema.pre('save', async function hashHospitalPassword() {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

hospitalSchema.methods.matchPassword = function matchPassword(password) {
  return bcrypt.compare(password, this.password);
};

export default mongoose.model('Hospital', hospitalSchema);
